# Capacitor App 音频加密保护加固方案（修订版 R2）

- 日期：2026-12-02
- 状态：已按独立评审意见修订，待复核
- 关联文档：
  - [docs/product/capacitor-app.md](../product/capacitor-app.md)
  - [docs/adr/ADR-0001-capacitor-native-audio.md](../adr/ADR-0001-capacitor-native-audio.md)
  - [docs/adr/ADR-0002-full-native-audio.md](../adr/ADR-0002-full-native-audio.md)
  - [独立评审报告](20261202-app-audio-hardening-plan-claude-review.md)

## 1. 现状与问题摘要

基于对现有构建脚本、打包检查与 iOS/Android 原生插件源码的审查（证据等级 E2，未在本轮执行构建或攻击实测）：

- **已满足的边界（E2）**：
  - `tools/build.mjs --app` 已从 `dist-app/` 剔除 `audio/`、`hanzi-writer-data/`、`record/`、`legacy/`。
  - `src/platform/audio/native-audio.js` 仅向原生桥接传入资源 ID（`reading-<12hex>` / `stroke-<12hex>`），不暴露密钥、明文 URL 或解密字节，且无 Web Audio 明文回退。
  - `tools/app-audio/prepare.mjs` 使用 AES-256-GCM（每文件 12 字节随机 nonce）加密全部 1,499 条音频（1,468 读音 + 31 笔画），iOS（`CryptoKit` + `AVAudioPlayer(data:)`）与 Android（`Cipher("AES/GCM/NoPadding")` + `MediaDataSource`）均纯内存解密播放，不落地明文临时文件。
- **主要缺口（E2 / E3）**：
  1. **【主要风险】Android APK 静态反编译即可定位主密钥并批量解包**：
     - `android/app/build.gradle` 中 `buildTypes.release.minifyEnabled` 为 `false`。
     - `NativeAudioKey.java` 将 `MASKED` 与 `MASK` 两个静态 `byte[]` 并排放在同一未混淆 Java 类中，`value()` 直接按位异或。
     - 常规 DEX 反编译（如 `jadx`）无需运行 App 或动态 Hook，即可定位 `NativeAudioKey` 并还原全局密钥，进而批量解密 `assets/secure-audio/*.bin`（E3，具体攻击耗时未实测）。
  2. **【门禁缺口】包检查未覆盖 `cap sync` 同步目录与最终 IPA/APK 归档**：
     - `tools/app-audio/check-package.mjs` 仅检查工作区 `dist-app/` 与加密目录，未扫描 `ios/App/App/public/`、`android/app/src/main/assets/public/`，也未校验最终打包后的 IPA/APK 归档。
  3. **【中等问题】文档与实现偏差 + 全库共用单把静态密钥**：
     - `ADR-0001` 提及“分段保护，并在可用时使用 Keychain/Keystore”，但当前两端仅做单处 `masked ^ mask`，未使用 Keychain/Keystore。
     - 全量 1,499 个 `.bin` 共用同一把 32 字节密钥，且关键临时缓冲区未在释放后做 best-effort 清零。
- **已审查非阻断项（E2，本轮不做无关重构）**：
  - `src/data/reading-audio.js` 与 `native-audio.js` 中的 catalog 元数据（ID、历史 URL 字符串、字节长度、SHA-256）不含 AES 密钥或明文音频。
  - iOS `-BishunSlowNativeAudio` 仅存在于 `#if DEBUG`（Release 的 `SWIFT_ACTIVE_COMPILATION_CONDITIONS` 为空），且只影响播放速率。
  - `SecureAudio` / `secure-audio` 命名与 ID 文件名公开不构成边界突破；两端 ID 正则已排除路径分隔符。

## 2. 边界与非目标

沿用 `docs/product/capacitor-app.md` 已批准的产品边界：

- **坚持完全离线、无账号、无服务端**。
- **目标**：防止直接解压 IPA/APK、常规静态反编译（如 `jadx` 直接还原密钥）和普通脚本批量提取。
- **非目标**：不承诺抵御 Frida/Xposed 动态 Hook、设备越狱/Root 内存 dump、或系统内录/麦克风翻录。

## 3. 分阶段加固方案

### P0-1：补全同步目录与最终 IPA/APK 归档门禁（发布阻断项）

- 升级 `tools/app-audio/check-package.mjs`：
  1. **排除范围按目录检查**：除 `dist-app/` 外，扫描 `ios/App/App/public/` 与 `android/app/src/main/assets/public/`，禁止出现任何明文音频（`.mp3/.m4a/.wav/.ogg/.webm`）以及 `audio/`、`hanzi-writer-data/`、`record/`、`legacy/` 整个排除目录（不仅限 `index.html`）。
  2. **严格模式 fail closed**：增加 `--strict-sync`（发布脚本默认开启）；若应已同步的原生 `public/` 目录缺失或不可读，直接失败而不静默跳过。
  3. **最终归档校验（`--archive <path>`）**：解包最终构建/签名后的 `.ipa` 或 `.apk` 到受控临时目录后执行全量检查：
     - 不含明文音频及上述排除目录；
     - 包内 `SecureAudio/` 或 `assets/secure-audio/` 的 `.bin` 数量、ID 集合与 `bytes + 28` 长度与 catalog 完全一致（不依赖 `ffprobe` 随机密文误判）；
     - 若已启用 NDK，校验预期 ABI 的 `.so` 存在且已 strip；
     - 工具缺失、归档不可读或数量不符时一律 fail closed。
  4. **新增生成源检查**：同步校验生成密钥文件（含未来 NDK 生成的 C/C++ 文件）存在且被 `git check-ignore` 忽略。

### P0-2：Android Release 开启 R8 混淆与资源压缩（基础卫生，非 NDK 替代）

- 在 `android/app/build.gradle` 的 `buildTypes.release` 中启用 `minifyEnabled true` 与 `shrinkResources true`。
- 在 `android/app/proguard-rules.pro` 中保持最小、可审计规则：
  - 依赖 Capacitor 8.6.2 自带的 `consumerProguardFiles`（已保留 `@CapacitorPlugin`、`Plugin` 子类、`@PluginMethod` 与运行时注解）；应用侧仅按需显式保留 `net.icomes.bishun.NativeAudioPlugin` 的 `@PluginMethod` 方法，不添加全包 `-keep`。
  - 允许 `NativeAudioKey` 混淆与内联；引入 NDK 后，显式保留 JNI `native` 方法签名或使用 `RegisterNatives`。
  - **明确安全定位**：R8 仅增加符号与结构定位成本，DEX 中的常量与异或逻辑仍可被静态恢复（E3），**不作为 P1-1（NDK）的等效替代**。
- **Android Release 可执行验收矩阵（E4 → E1 门禁）**：
  - 执行 `assembleRelease` 并核查 merged ProGuard rules 与 mapping 产出（mapping 妥善保管、不随包发布）；
  - 核验 Release 包 `debuggable` 与 WebView 调试未意外开启；
  - 在真机/模拟器安装 Release 包并实测：启动、首页查询、读音与笔画播放（`started`/`ended`）、中途取消、快速连续切字/切音、前后台切换暂停与恢复、无效 ID 与损坏 `.bin` 明确失败（无 Web Audio 回退）。

### P1-1：Android 密钥重组（及可选 KDF）下沉至 NDK 原生库（Android Release 决策门）

- **定位**：若坚持“常规 `jadx` 静态反编译不能直接恢复全库密钥”的目标，**P1-1 为 Android Release 必选阻断项**。若决定暂不引入 NDK，必须由用户书面批准降级目标，明确接受“Android 仍存在 DEX 静态恢复全库密钥的残余风险”，且不得宣称达到原防护目标。
- **最小工程范围**：仅将密钥分段材料、重组逻辑（及可选 KDF）下沉到轻量 C/C++ 模块（`libnative_audio_key.so`），继续复用现有 Java `Cipher("AES/GCM/NoPadding")` 与 `MediaDataSource`，避免把整个播放状态机迁入 C++ 带来无收益的内存与生命周期风险。
- **工程契约**：
  1. **工具链与 ABI**：在 `android/app/build.gradle` 固定并记录 NDK 与 CMake 版本，明确发布 ABI 列表（如 `arm64-v8a`、`armeabi-v7a`）。
  2. **生成源隔离**：`prepare.mjs` 生成的 C/C++ 密钥源码路径纳入 `.gitignore` 与 `check-package.mjs` 检查。
  3. **编译与符号保护**：Release 开启 `-fvisibility=hidden`、内联优化与符号 strip，并在打包后验证 `.so` 无多余导出符号。
  4. **JNI 绑定与 R8 兼容**：使用 `RegisterNatives` 或在 `proguard-rules.pro` 精确保留 Java `native` 方法签名，防止 Release 出现 `UnsatisfiedLinkError`。
  5. **失败路径**：`System.loadLibrary` 失败、JNI 异常或返回空密钥时，必须走 `emit("failed", id)` + `call.reject(...)`，不得崩溃或回退明文。
  6. **回归验证**：在 Debug 与 R8 Release 包上重新跑通上述播放、取消、快速切换与后台恢复验收矩阵。

### P1-2：多段分散存储 + 按资源 ID 派生单文件密钥（可选纵深防御）

- **定位与优先级**：降为**可选纵深防御**，建议在 P0 与 P1-1 完成后再决定是否实施，不作为 P1-1 的替代。
- **安全收益边界（E2 / E3）**：因资源 ID 在前端 catalog 中公开，一旦客户端主密钥材料与 KDF 算法被静态还原，攻击者仍可离线批量派生所有文件密钥。因此 P1-2 **不提升静态全库恢复的计算门槛**，其实际价值在于**限制单次运行时密钥观察（如某次 `SecretKeySpec`/`SymmetricKey` dump）的直接影响域为单条音频**。
- **若采用，须满足的协议契约**：
  1. 固定单算法与域分离上下文：选用 `HMAC-SHA256(key = masterKey, data = "bishun-audio-v2:" + id)`（UTF-8 编码）派生 32 字节 AES-256-GCM 内容密钥，不留运行时隐式回退。
  2. 保持密文封装 `nonce(12) || tag(16) || ciphertext` 与 `bytes + 28` 长度不变。
  3. 使用固定测试向量对齐 `prepare.mjs`、iOS Swift 与 Android 实现（逐字节一致），并覆盖跨端成功、错误 ID、篡改 tag/ciphertext 的失败测试。
  4. 实施时全量重加密全部 1,499 条 `.bin`，严禁保留旧全局密钥的静默回退；真机播放耗时（预计极小，E3）在实施后补测确认（E4）。

### P2：文档勘误与有限内存卫生

- **ADR 历史保留与勘误**：
  - 在 `ADR-0001` 增加“实现勘误/后续修订”说明，保留原决策正文的同时明确当前离线方案未使用 Keychain/Keystore，实际采用原生静态分段混淆与（待落地的）Android R8/NDK。
  - `ADR-0002:25` 的“所有音频共用同一内容密钥”保持不变，仅在 P1-2 实际落地后再修订。
- **内存清零（非阻断 best effort）**：
  - 在构造 `SymmetricKey` / `SecretKeySpec` 后对临时字节数组执行清零（如 `Arrays.fill` / `resetBytes`），但明确记录 Java `Cipher`/`SecretKeySpec`、GC 与 Swift `CryptoKit` 内部副本不可完全控制，不宣称可靠防内存 dump。
  - Android `MemoryDataSource` 需在 completion、error、cancel、`handleOnPause` 及 prepare/start 异常的所有释放路径上，确保 `MediaPlayer` 停止并释放后才清零内部字节数组；严禁假设 `player.release()` 会自动调用 `close()`，改动后必须重跑取消与快速切换回归。

## 4. 实施与复核顺序

1. **先修门禁与基线（P0-1 + P0-2）**：补全 `check-package.mjs`（含同步目录与最终 IPA/APK 归档扫描），开启 Android R8 并完成 Release 验收矩阵。
2. **明确 Android 静态防护决策（P1-1）**：按工程契约落地 NDK 密钥重组模块并验证 Release；或由用户明确批准降级残余风险。
3. **可选纵深与收尾（P1-2 + P2）**：按需实施 Per-file 派生（含协议向量与全量重加密），完成 ADR 勘误与有限内存卫生。
4. **独立复核**：上述每阶段实际代码改动完成后，由独立会话/不同 Harness 复核 diff、最终归档检查日志与真机/Release 实测证据。
