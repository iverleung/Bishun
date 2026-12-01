# Capacitor App 音频加密保护加固方案（草案）

- 日期：2026-12-02
- 状态：待独立评审
- 关联文档：
  - [docs/product/capacitor-app.md](../product/capacitor-app.md)
  - [docs/adr/ADR-0001-capacitor-native-audio.md](../adr/ADR-0001-capacitor-native-audio.md)
  - [docs/adr/ADR-0002-full-native-audio.md](../adr/ADR-0002-full-native-audio.md)

## 1. 现状与问题摘要

基于对现有构建脚本、打包检查与 iOS/Android 原生插件源码的审查：

- **已满足的边界（E2）**：
  - `tools/build.mjs --app` 已从 `dist-app/` 剔除 `audio/`、`hanzi-writer-data/`、`record/`、`legacy/`。
  - `src/platform/audio/native-audio.js` 仅向原生桥接传入资源 ID（`reading-<12hex>` / `stroke-<12hex>`），不暴露密钥、明文 URL 或解密字节，且无 Web Audio 明文回退。
  - `tools/app-audio/prepare.mjs` 使用 AES-256-GCM（每文件 12 字节随机 nonce）加密全部 1,499 条音频（1,468 读音 + 31 笔画），iOS（`CryptoKit` + `AVAudioPlayer(data:)`）与 Android（`Cipher("AES/GCM/NoPadding")` + `MediaDataSource`）均纯内存解密播放，不落地明文临时文件。
- **主要缺口（E2 / E3）**：
  1. **【主要风险】Android APK 可被极低成本静态批量解包**：
     - `android/app/build.gradle` 中 `buildTypes.release.minifyEnabled` 为 `false`。
     - `NativeAudioKey.java` 将 `MASKED` 与 `MASK` 两个静态 `byte[]` 并排放在同一未混淆 Java 类中，`value()` 直接按位异或。
     - 通过 `jadx` 反编译 APK 即可直接读取密钥并批量解密 `assets/secure-audio/*.bin` 全量 1,499 条音频，无需运行 App 或动态 Hook。
  2. **【中等问题】单把全局静态密钥 + 与 ADR-0001 描述不一致**：
     - 全量 1,499 个 `.bin` 共用同一把 32 字节密钥，单点泄露即全库失效。
     - `ADR-0001` 提及“分段保护，并在可用时使用 Keychain/Keystore”，但实际两端仅做单处 `masked ^ mask`，未使用 Keychain/Keystore。
  3. **【次要缺口】同步产物检查覆盖不全**：
     - `tools/app-audio/check-package.mjs` 仅检查 `dist-app/` 与加密目录，未检查 `cap sync` 后的 `ios/App/App/public/` 和 `android/app/src/main/assets/public/`。
  4. **【次要卫生】密钥/明文缓冲区未在用后显式清零**：
     - 构造 `SymmetricKey` / `SecretKeySpec` 后的临时密钥字节数组未显式清零；Android `MemoryDataSource` 释放时未清零内部字节数组。

## 2. 边界与非目标

沿用 `docs/product/capacitor-app.md` 已批准的产品边界：

- **坚持完全离线、无账号、无服务端**。
- **目标**：防止直接解压 IPA/APK、常规静态反编译（如 `jadx` 直接还原密钥）和普通脚本批量提取。
- **非目标**：不承诺抵御 Frida/Xposed 动态 Hook、设备越狱/Root 内存 dump、或系统内录/麦克风翻录。

## 3. 分阶段加固方案

### P0-1：补全原生同步目录校验（低成本、无风险）

- 调整 `tools/app-audio/check-package.mjs`：
  - 若 `ios/App/App/public` 或 `android/app/src/main/assets/public` 存在，同样校验其中不含 `.mp3/.m4a/.wav/.ogg/.webm` 明文音频，且不含 `record/`、`legacy/`。
  - 若需严格门禁，可增加 `--strict-sync` 参数（或在检测到原生 `public/` 存在时默认检查），防止误将非 `--app` 构建产物同步进原生工程。

### P0-2：Android Release 开启 R8 混淆与资源压缩

- 在 `android/app/build.gradle` 的 `buildTypes.release` 中启用：
  - `minifyEnabled true`
  - `shrinkResources true`
- 在 `android/app/proguard-rules.pro` 中补充 Capacitor 8.6.2 与 `NativeAudioPlugin` 的最小 keep 规则（保留 `@CapacitorPlugin` 类名及 `@PluginMethod` 注解方法、回调接口），同时允许 `NativeAudioKey` 及其内部还原逻辑被 R8 混淆与内联。

### P1-1：Android 密钥组装（及可选派生）下沉至 NDK 原生库（`.so`）

- 将 `NativeAudioKey` 从 `classes.dex`（Java）移出，改为 `prepare.mjs` 生成 C/C++ 头文件/源文件（位于已 gitignore 路径），通过 Android NDK + CMake 编译为原生 `.so`（例如 `libnative_audio_key.so`），Release 构建开启 `-fvisibility=hidden`、内联与符号 strip。
- Java `NativeAudioPlugin` 通过 JNI 调用原生方法获取解密所需的派生密钥（或直接传入密文与 `id`，在 C 层完成密钥重组与派生，甚至进一步减少 Java 侧密钥停留时间）。
- **收益**：将 Android 的静态提取难度从“1 分钟 `jadx` 看 Java 源码”提升到“需要逆向 stripped ELF 二进制 + 反汇编/模拟执行”，与 iOS Mach-O 处于同一量级。
- **权衡备选**：若当前阶段暂不引入 NDK 工具链，需明确记录为“Android 发布前阻断项”或由 Reviewer 评估是否可用“R8 + 多段分散密钥重组”作临时替代。

### P1-2：多段分散存储 + 按资源 ID 派生单文件密钥（Per-file Key）

- `tools/app-audio/prepare.mjs`：
  - 主密钥 `masterKey`（32 字节）拆分为多段混淆片段（例如 4 段各自独立的 mask/table 与非相邻位运算/置换），分别生成到 iOS Swift 源码与 Android C/C++（或 Java）源码中。
  - 对每条资源 `id`，使用 `HMAC-SHA256(key = masterKey, data = id)`（或 `HKDF-SHA256`）派生该文件专属的 32 字节 AES-256-GCM 内容密钥，再加密生成 `${id}.bin`。
- iOS `NativeAudioPlugin.swift` 与 Android `NativeAudioPlugin.java` 在 `play(id)` 时根据 `id` 实时派生对应文件密钥后执行 `AES.GCM.open` / `Cipher.doFinal`。
- **收益**：不再存在“静态提取一处常量即暴露全部 1,499 条音频”的单点密钥；即便动态 dump 某次播放的 `SecretKeySpec`，也仅对应单条音频。

### P2：文档对齐与内存卫生

- 更新 `ADR-0001` / `ADR-0002`：移除离线场景下不准确的“使用 Keychain/Keystore”表述，改写为“原生多段混淆 + Android R8/NDK + 按资源 ID 派生单文件密钥”。
- 内存卫生：
  - iOS / Android 在构造完 `SymmetricKey` / `SecretKeySpec` 后，对临时还原出的主密钥/派生密钥可变字节缓冲区执行清零。
  - Android `MemoryDataSource.close()`（及 `MediaPlayer` 释放时）清零内部 `byte[]` 引用。

## 4. 重点请 Reviewer 评估的问题

1. **Android NDK 性价比**：对于本项目的团队与构建环境（Capacitor 8.6.2，无其他原生 C++ 依赖），引入 NDK + CMake 的维护成本与带来的抗静态反编译收益是否匹配？是否存在更轻量但同等有效的替代？
2. **R8 兼容性风险**：开启 `minifyEnabled true` 与 `shrinkResources true` 后，Capacitor 插件注解反射、WebView JS Bridge 或 `res/` 资源引用是否有已知踩坑点，需要哪些精确的 `proguard-rules.pro`？
3. **Per-file 密钥派生**：每次 `play()` 增加 1 次 `HMAC-SHA256`（输入为十几字节的 `id`）在真机上性能完全可忽略，但是否能实质提高提取门槛？还是在主密钥未离开客户端的前提下收益有限？
4. **是否有遗漏攻击面**：例如 JS Bundle 中的 `reading-audio-v2-catalog.json` 元数据、iOS `Info.plist` / `SecureAudio` 资源命名、`-BishunSlowNativeAudio` 调试参数、或 `check-package.mjs` 遗漏项。
