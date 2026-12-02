# Capacitor App 音频加密保护加固方案独立评审

- 日期：2026-12-02
- 被评审对象：[Capacitor App 音频加密保护加固方案](20261202-app-audio-hardening-plan.md)（原草案及修订版 R2）
- Reviewer：Claude Code/ark-code-latest（独立只读评审，非本方案 Owner）
- 评审范围：方案、已批准产品边界、ADR-0001/0002、构建与包检查脚本、iOS/Android 原生音频实现、Web 原生桥接及现有测试/交接记录。
- 评审方式：仅阅读源码与文档；本轮未执行 Bash、构建、测试、反编译或真机验证，未读取或输出密钥及密文内容。

## 1. 总结结论

**有条件通过方案方向，不建议将当前草案直接作为“Android 发布前已完成加固”的依据。**

- **P0-1、P0-2、P2 的方向正确且应实施。** P0-1 是低成本查漏；P0-2 是 Android Release 的基本卫生，但 R8 不是密钥保护；P2 的文档纠偏必要，内存清零只能作为 best effort。
- **P1-1（NDK）与当前方案的 Android 抗静态提取目标相匹配。** 如果仍要求“常规 `jadx` 静态反编译不能直接恢复全库密钥”，应把 NDK 或等效的原生密钥组装列为 Android Release 阻断项；R8 + 多段 Java 常量不是同等替代。若用户接受较低门槛，必须明确记录残余风险，而不能同时宣称达到原目标。
- **P1-2（Per-file 派生）可以缩小动态泄露后的影响范围，但不能解决静态主密钥恢复。** 它不应被描述为防止全库离线解密的主要措施，建议降为可选的纵深防御，在 NDK 与包门禁完成后再评估。
- 作为发布方案，当前还缺少**最终 IPA/APK 归档内容检查**和**Android Release 实际运行验证**。这两项在下列 blocker/major 关闭前，不应给出发布级安全结论。

产品边界本身不需要扩大：已批准的 `docs/product/capacitor-app.md:20-24` 只要求防止直接解压、普通脚本批量提取，并明确不承诺抵御 Frida、内存 dump、系统录音或专业逆向。本评审不要求把离线客户端变成不可逆向系统。

## 2. 证据等级与已确认事实

### 2.1 本轮证据边界

- **E1（本轮已实测）**：无。本轮按 reviewer 权限未执行任何命令或测试。
- **E2（源码/文档证据）**：下述文件与行号均已直接阅读。
- **E3（推断）**：由代码行为、密码学关系或构建机制推导，尚未用攻击实验或真机测试裁决。
- **E4（未验证）**：NDK 实际工具链、R8 Release 运行、最终安装包内容、真机性能/听感等，不能凭静态阅读宣称通过。
- 交接中的历史实测（例如 `docs/handoffs/20261123-doubao-T-0003.md:18-24`）只能作为历史记录，**不替代本轮 Release 验证**。

### 2.2 与方案判断一致的现状

| 事实 | 证据 |
|---|---|
| App 构建删除 `audio/`、`hanzi-writer-data/`、`record/`、`legacy/` | `tools/build.mjs:24-30`，E2 |
| 准备脚本对 catalog 全量资源使用随机 12 字节 nonce 的 AES-256-GCM，并逐条回解校验；封装为 `nonce || tag || ciphertext` | `tools/app-audio/prepare.mjs:6-15,25-35`，E2 |
| 两端原生均从加密资源读取并在内存解密，未将明文写入临时文件 | `ios/App/App/NativeAudioPlugin.swift:51-95`、`android/app/src/main/java/net/icomes/bishun/NativeAudioPlugin.java:49-119`，E2 |
| JS 桥接仅传 `reading-<12hex>`/`stroke-<12hex>` ID，原生事件归一化为 `{id, phase}` | `src/platform/audio/native-audio.js:4-12,47-67`，E2 |
| Android Release 当前关闭压缩/混淆 | `android/app/build.gradle:19-23`，E2 |
| Android 当前由同一 Java 类中的两个字节数组异或得到全局密钥，插件每次播放调用它 | `tools/app-audio/prepare.mjs:13-17,40`、`NativeAudioPlugin.java:72-77`，E2；具体密钥值未读取 |
| 当前包检查未扫描 `ios/App/App/public/` 或 `android/app/src/main/assets/public/` | `tools/app-audio/check-package.mjs:16-25,33-46`，E2 |
| Capacitor 8.6.2 自身提供 `consumerProguardFiles`，并已有注解、插件类、`@PluginMethod` 与回调 keep 规则 | `node_modules/@capacitor/android/capacitor/build.gradle:42-57`、`.../proguard-rules.pro:8-40`，E2 |
| 原生插件通过反射读取 `@CapacitorPlugin` 和 `@PluginMethod`，插件调用最终通过 `Method.invoke` | `node_modules/@capacitor/android/capacitor/src/main/java/com/getcapacitor/PluginHandle.java:31-60,126-158`，E2 |

因此，方案对“Android 静态提取成本明显低于 iOS”和“同步目录检查不完整”的判断有源码依据；但“反编译一分钟”及具体攻击耗时没有本轮实验支持，应标为 E3/E4，而非 E1。

## 3. 分阶段方案逐项评审

### 3.1 P0-1：补全原生同步目录校验

**必要性：高；可行性：高；风险：低。批准实施，但需扩大为真正的发布门禁。**

1. 当前 `check-package.mjs:16-21` 只扫描 `dist-app` 和两个精确页面路径；`cap sync` 后的两个原生 `public/` 目录没有检查。由于这两个目录在 `.gitignore:46-52` 中被忽略， stale/误同步产物不容易通过 Git diff 暴露，方案指出该缺口是正确的（E2/E3）。
2. 建议对存在的 `ios/App/App/public/` 与 `android/app/src/main/assets/public/` 递归检查：
   - 不含 `.mp3/.m4a/.wav/.ogg/.webm` 等明文音频；
   - 不含整个 `audio/`、`hanzi-writer-data/`、`record/`、`legacy/` 排除目录，而不只是 `record/index.html` 和 `legacy/index.html`；
   - 对严格模式，在应已执行 sync 的发布流程中目录不存在或不可读时 fail closed，避免“目录缺失即跳过”被误当通过。
3. `--strict-sync` 可以保留为兼容选项，但发布任务应默认启用严格检查；不要只依赖开发者记得额外传参。
4. **文件系统扫描仍不等于安装包扫描。** 应将最终 IPA/APK 解包到受控临时目录后重复上述检查，并检查 Android `assets/secure-audio`、iOS `SecureAudio` 的数量、ID 集合和 `bytes + 28` 长度。不要把 `ffprobe` 对随机密文的识别结果作为唯一判据，ADR-0002:26 已说明其不稳定。
5. 若 P1-1 引入生成的 C/C++ 源文件，`check-package.mjs:22-25` 的存在性与 `git check-ignore` 检查也要同步覆盖新增路径；若 `.so` 是构建生成物，则检查 Release 包内各 ABI 的库是否存在，而非要求 `.so` 提交仓库。

**结论：P0-1 本身无安全反作用，但当前描述还缺少最终归档检查，见 B1。**

### 3.2 P0-2：Android Release 开启 R8 与资源压缩

**必要性：高；可行性：高；安全收益：中等且有限；兼容性风险：需 Release 实测。批准，但不得作为 NDK 的等效替代。**

1. `android/app/build.gradle:21` 当前确为 `minifyEnabled false`。开启 `minifyEnabled true`、`shrinkResources true` 可减少类名、方法和无用代码暴露，并改善包体，属于合理基线（E2）。
2. **R8 不会使秘密不可恢复。** 对 `prepare.mjs:40` 生成的两个静态数组，R8 可能重命名、内联或重排异或逻辑，但常量和等价计算仍随 DEX 发布；攻击者仍可从还原后的代码或运行时输入/输出恢复密钥（E3）。因此 P0-2 的收益是增加定位和理解成本，不是消除单点全局密钥。
3. Capacitor 兼容性已有较好的起点：库模块通过 `consumerProguardFiles 'proguard-rules.pro'` 向应用传递规则（`node_modules/@capacitor/android/capacitor/build.gradle:50`），规则保留了带 `@CapacitorPlugin` 的 public 类、`Plugin` 子类、`@PluginMethod` 方法、运行时注解与回调（同目录 `proguard-rules.pro:8-40`）。本项目的 `NativeAudioPlugin` 同时满足“带注解”和“继承 `Plugin`”两类规则，`MainActivity.java:9` 又显式注册该类，故无需再添加一条过宽的“保留整个应用所有类”的规则（E2）。
4. 建议应用侧只保留必要、可审计的规则，并在实施时查看 merged rules/构建警告：
   - 保持运行时注解及 Capacitor consumer rules 生效；若现有默认配置已保留，不重复制造宽泛例外。
   - 如为防误配显式保留，可限定 `net.icomes.bishun.NativeAudioPlugin` 及其 `@PluginMethod` 方法；`NativeAudioKey` 不应被整条 `-keep` 固定为易定位名称。
   - 引入 JNI 后，必须保留 Java `native` 方法签名，或采用明确的 `RegisterNatives` 绑定并验证混淆后的名称；只 strip `.so` 而忽略 Java 侧 JNI 名称会导致 Release 才出现 `UnsatisfiedLinkError`。
5. `shrinkResources` 与 `assets/secure-audio/*.bin` 不是同一类资源，通常不会按 R8 可达性删除 assets；但最终包内资源数量仍需由 P0-1 的归档检查确认（E3/E4）。不要假设它替代音频资源校验。
6. 现有 Android 测试只有模板级测试，历史交接仅记录 `assembleDebug`（`docs/handoffs/20261123-doubao-T-0003.md:21-24`），不能证明 R8 Release 的 JS Bridge 或音频路径可用。至少应新增并实测：Release 构建、安装启动、Web 查询、读音与笔画播放开始/结束、取消、快速切换、后台恢复、无效 ID/损坏密文失败。还要确认 Release WebView 调试配置没有意外开放。

**结论：P0-2 是必要基线，但方案中“允许 NativeAudioKey 混淆内联”的表述必须同时注明仍可静态恢复，避免高估收益。**

### 3.3 P1-1：Android 密钥组装下沉 NDK

**必要性：取决于是否坚持当前抗静态目标；在本评审中建议作为 Android Release 门槛。可行性：中高；维护成本：中等； residual risk 仍存在。**

1. 将密钥片段和重组/派生逻辑从 DEX 移至 stripped native library，确实会提高普通 Java 反编译和脚本批量提取的门槛，攻击者需要转向 ELF 静态分析、模拟执行或动态观察（E3）。这与方案第 2 节“抵御常规静态反编译，不承诺抵御专业逆向”的边界相符。
2. 但 NDK **不是密码学秘密托管**：所有片段、算法和输入仍随 APK 分发，密钥最终仍需在设备上可用。`-fvisibility=hidden`、strip、内联只减少符号与降低可读性，不能保证 `.rodata` 或指令中不存在可恢复材料，也不应与 Keychain/Keystore 的硬件保护混为一谈（E3）。
3. 当前工程无 C++ 依赖，新增 NDK/CMake 会增加本机/SDK 管理、ABI、JNI、Release 混淆、CI 与排错成本。为控制范围，建议第一步只做**原生密钥重组及可选 KDF**，继续使用现有 Android `Cipher` 和 `MediaDataSource`；把 AES 解密、MediaPlayer 全部搬入 C/C++ 会增加内存所有权和播放状态机风险，却不会改变动态内存 dump 的非目标边界。
4. 实施清单至少包括：固定并记录 NDK/CMake 版本、ABI 策略、`System.loadLibrary` 失败路径、JNI 异常处理、生成源文件 gitignore、Release strip/visibility、R8 保留 JNI 绑定，以及 Debug/Release 的播放回归。上述环境当前均为 E4，不能仅凭方案文字视为可构建。
5. “暂不引入 NDK”只能是用户明确接受的降级路径。降级后 Android 仍可发布为“具有基础混淆的离线加密资源”，但不得再宣称已达到“普通 `jadx` 无法恢复全库密钥”的目标。

**结论：在当前目标下收益与成本基本匹配；建议保留 P1-1，并把它从可选项改成明确的 Release 决策门。R8 + Java 多段分散不构成同等替代，见 B2。**

### 3.4 P1-2：多段分散 + 按资源 ID 派生 Per-file Key

**必要性：中低；可行性：高；性能风险：预计低但未实测；安全收益：仅限特定泄露场景。建议降级为可选纵深防御。**

1. 多段分散只是在不同位置保存同一逻辑主密钥；如果所有段与重组代码都在客户端，静态攻击者最终仍可恢复主密钥（E3）。它与 NDK 可以叠加，但不是独立的信任边界。
2. `HMAC-SHA256(masterKey, id)` 的输出可作为 32 字节 AES 密钥，方案在数学上可行。每次播放多一次短输入 HMAC，预计相对于资源读取、GCM 解密与媒体初始化很小，但这是 E3；真机耗时仍为 E4，不应写成“已证明完全可忽略”。
3. **主要局限：catalog 已公开全部 ID，且攻击者拥有 APK/IPA 中的主密钥材料与派生算法。** 一旦恢复 `masterKey`，即可离线对全部 ID 重算所有文件密钥，再批量解密。Per-file 派生不会增加静态全库恢复的计算门槛，也不要求攻击者逐条运行动态 Hook（E2/E3）。
4. 实质收益是：若攻击者只在某次 `Cipher.init`/`SecretKeySpec` 或 iOS 对应调用处观察到一个派生密钥，该观察值默认只解密一条音频，减少一次性 dump 的直接收益。但若 Hook 点位于主密钥重组或 HMAC 内部，仍可获得全库能力。因此方案第 67 行的收益描述应限定为“限制单点运行时密钥观察的直接影响”，不能表述为消除全库单点。
5. 若决定采用，必须在实施前补齐协议细节：
   - 固定 KDF 版本与 domain separation（例如独立协议标签 + UTF-8 ID），避免未来算法/上下文歧义；HMAC 或 HKDF 二选一，不留运行时隐式选择。
   - `prepare.mjs` 用同一派生密钥加密并回解每条资源，iOS/Android 用共享测试向量逐字节对齐；保留当前 `nonce || tag || ciphertext` 和 `bytes + 28` 格式可最小化包检查变化。
   - 全量重生成两端密文，不提供旧全局密钥的静默回退；否则旧密钥继续成为全库单点。
   - 同步修订 `ADR-0002:25` 的“所有音频共用同一内容密钥”，并增加跨端成功、错误 ID、篡改 tag/ciphertext 的失败测试。
6. 在 P1-1 尚未完成时，优先做 P1-2 容易产生“已解决静态提取”的错觉。建议顺序为 P0 → P1-1/明确风险接受 → 再按实际攻击模型决定 P1-2。

### 3.5 P2：文档对齐与内存卫生

**必要性：文档高、清零低到中；可行性：高；风险：主要在错误承诺与播放生命周期。批准但需限定表述。**

1. `ADR-0001:36` 的“在可用时使用 Keychain/Keystore”与当前 `prepare.mjs:39-40` 和两端插件实现不符。应增加实现状态/勘误或后续决策，明确当前没有使用硬件密钥库；不要只在 ADR 中换词而不改实现。
2. ADR 是已采纳决策记录，建议保留历史决策并添加“当前实现/后续修订”说明，而不是无痕改写当时事实。若 P1-2 未实施，`ADR-0002:25` 的共用密钥描述仍应保留；实施后再更新。
3. Android 可在 `SecretKeySpec` 构造后对不再需要的派生密钥临时数组做 `Arrays.fill`，但 `SecretKeySpec`、`Cipher`、提供者内部及 GC 可能保留副本，清零不能保证内存中无密钥（E3）。同理，iOS `Data`、`SymmetricKey` 与 CryptoKit 内部生命周期不受简单 wipe 完全控制。
4. `NativeAudioPlugin.java:133-155` 的 `MemoryDataSource.bytes` 当前为 `final`，`close()` 为空。要清零就必须明确在 completion、error、cancel、`handleOnPause`、prepare/start 失败等所有释放路径调用，并保证 MediaPlayer 不再读取后再擦除；不能假设 `player.release()` 一定已经调用该 `close()`（E4）。同时要考虑 `encrypted`、`ciphertextAndTag`、`plaintext` 等其他临时数组，避免只清一个引用却留下其他明文副本。
5. 在既已排除内存 dump 的威胁模型下，清零不是发布阻断项。文档应写“减少可复用缓冲区驻留的 best effort”，不得宣称可靠防 dump；任何实现都要重新覆盖取消和快速切换，防止擦除仍被播放器使用的数据。

## 4. 对方案第 4 节四个重点问题的明确回答

### Q1：Android NDK 性价比是否匹配，是否有同等轻量替代？

**匹配当前目标；没有证据表明 R8 + 多段 Java 常量能同等替代。** 对无账号、完全离线的客户端，NDK 只能提高逆向成本，不能提供硬件级秘密保护。鉴于项目无现有 C++ 依赖，应把实现限制在一个小型密钥/KDF 模块，避免扩大到整个播放栈。若团队不愿承担工具链成本，正确选择是明确降低 Android 防护目标并留痕，而不是把 R8 描述为等效措施。（E2/E3；工具链与真实攻击成本 E4）

### Q2：R8 的已知兼容风险与精确 keep 规则是什么？

最大风险是运行时注解和反射索引，不是普通 Java 直接调用：Capacitor 在 `PluginHandle.java:35-60,145-158` 读取 `@CapacitorPlugin`、`@PluginMethod` 并按方法名反射调用。当前 8.6.2 依赖已经通过 consumer rules 提供相应保护（`proguard-rules.pro:8-28`），所以不应再盲目添加全包 `-keep`。应用侧可按需显式保留 `NativeAudioPlugin` 的注解方法，确保运行时注解保留；JNI 后另保留 native 方法签名或采用显式注册。`MainActivity` 的显式 `registerPlugin` 是强引用，Manifest 组件也应由 AGP 规则保护，但最终仍以 Release 实测为准。资源压缩不应替代 assets 数量校验。由于本轮没有构建，merged rules、R8 full mode 优化结果和 WebView 实机行为均为 E4，不能仅凭规则文本关闭风险。

### Q3：Per-file 派生是否实质提高提取门槛？

**对“只观察某次播放的文件密钥”有实质收益；对“静态恢复主密钥后批量离线解密”没有实质门槛提升。** 所有 ID 都在公开 catalog 中，攻击者可在恢复主密钥后自行重放 HMAC/HKDF。性能预计不是主要问题，但真正价值是泄露影响域隔离，而不是抗静态提取。建议可选实施，并修正方案中可能造成的过强安全暗示。（E2/E3，性能 E4）

### Q4：还有哪些遗漏攻击面或检查项？

- **最终 IPA/APK 未纳入检查**：这是最重要的遗漏；工作区目录通过不代表归档、签名、资源处理后的包通过。
- **同步目录可能陈旧**：`app:sync` 会重建 App 产物，但手动 `cap sync` 或非 `--app` 构建后的目录仍可能残留；严格模式要防止目录缺失/不可读静默跳过。
- **排除目录检查过窄**：除 `record/`、`legacy/`，还应覆盖 `audio/`、`hanzi-writer-data/`，并按目录而非只按 `index.html` 检查。
- **catalog 元数据不是密钥泄露**：`src/data/reading-audio.js:1-14` 和 `native-audio.js:2-5` 会包含 ID、原明文 URL 字符串、长度、SHA-256 等。这些元数据帮助定位资源和校验长度，但不提供 AES 密钥或明文；静态 `/audio/...mp3` 字符串在文件被删除后不是可播放 URL。可记录该暴露面，不建议为此做无收益的复杂脱敏。
- **iOS 调试参数不是 Release 后门**：`-BishunSlowNativeAudio` 位于 `#if DEBUG`（`NativeAudioPlugin.swift:70-75`），Release target 的 `SWIFT_ACTIVE_COMPILATION_CONDITIONS` 为空（`project.pbxproj:400-419`），E2；其只改变播放速率，不暴露密钥。
- **资源命名本身可接受**：`SecureAudio`/`secure-audio` 与 ID 文件名公开只便于定位密文，不违反边界。两端 ID 正则排除路径分隔符，当前未见路径穿越（E2）。
- **新增构建面**：NDK 后应检查 ABI `.so`、符号 strip、JNI 失败路径、生成源文件 ignore、R8 mapping 的保管；mapping/归档日志不得公开发布。
- **其他 Release 配置**：可顺带核验 Android Release `debuggable`、WebView debugging 与备份策略，但当前实现没有落地明文缓存，不能把 `allowBackup=true` 直接等同于音频泄露。是否调整应另有证据，不在本方案做无关修改。

## 5. 分级评审意见

### Blocker

#### B1：发布门禁只覆盖工作区，未覆盖最终 IPA/APK

- 位置：方案 P0-1（草案 `:41-45`）；`tools/app-audio/check-package.mjs:16-46`；产品发布阻断边界 `docs/product/capacitor-app.md:20-24`。
- 原因：即使补扫两个原生 `public/`，仍可能漏掉最终包中由资源处理、旧构建或手工操作带入的明文文件。当前方案没有要求对实际发布归档复核，无法支撑“IPA/APK 不含可播放明文音频”的发布级结论。
- 建议：将“最终 IPA/APK 解包扫描 + 加密资源 ID/数量/长度核对 + 排除目录不存在”加入发布验收和 CI/发布脚本；目录不可读、工具缺失或数量不符均 fail closed。完成并实测前，只能称工作区检查通过，不能称发布包检查通过。

#### B2：若坚持抗 `jadx` 目标，P1-1 不能仅以 R8/多段 Java 替代后放行

- 位置：方案 P0-2、P1-1（草案 `:47-59`）；`android/app/build.gradle:19-23`；`tools/app-audio/prepare.mjs:39-40`。
- 原因：R8 与多段分散保留全部秘密材料和算法于客户端 DEX，无法形成与原生二进制相同性质的提取成本提升。草案把“不引入 NDK”的备选交由评审决定，但没有定义何种残余风险可接受。
- 建议：二选一并写入批准记录：① Android Release 前完成 NDK 及回归；或② 用户明确接受 Android 仍可能被常规 DEX 静态分析恢复全库密钥，并相应降低方案目标/发布声明。不能在没有该决策时把 P0-2 通过等同于 Android 加固目标完成。

### Major

#### M1：P1-2 的安全收益需要收窄，避免“Per-file 即消除全库单点”

- 位置：方案 P1-2（草案 `:61-67`）。
- 原因：主密钥与 KDF 均可被恢复时，攻击者可用公开 ID 离线派生全部密钥；只有特定运行时单点观察的影响域被缩小。
- 建议：改为“可选纵深防御/限制单次密钥观察影响”，不得作为 P1-1 替代；补充 KDF 版本、domain separation、跨端测试向量和全量重加密迁移方案后再实施。

#### M2：R8 改动缺少 Android Release 的可执行验收矩阵

- 位置：方案 P0-2（草案 `:47-52`）；`docs/handoffs/20261123-doubao-T-0003.md:21-24`；现有 Android 测试仅模板用例。
- 原因：注解/反射规则有源码依据，但“规则存在”不等于混淆后的 Bridge、播放与取消可用；历史仅证实 Debug 编译，Android 设备运行仍为 E4。
- 建议：验收至少包括 `assembleRelease`、安装启动、读音与笔画完整播放、取消、快速输入、后台/恢复、无效 ID/损坏资源失败，以及 merged rules/JNI（如有）检查。结果须区分自动化、模拟器与真机，未执行项明确 E4。

#### M3：NDK 方案缺少生成物、JNI 与失败路径的工程契约

- 位置：方案 P1-1（草案 `:54-59`）。
- 原因：只写“生成 C/C++ + CMake + strip”不足以防止新源文件误入 Git、R8 改坏 JNI 名称、某 ABI 漏库或加载失败导致播放崩溃。
- 建议：补充固定工具链/ABI、gitignore 与包检查、JNI 保留策略、`loadLibrary` 失败时明确 reject、Release 符号检查，以及取消/快速切换回归。优先只下沉密钥/KDF，避免无收益地重写播放栈。

### Minor

#### m1：P0-1 的排除目录范围仍不完整，严格模式语义需 fail closed

- 位置：方案 P0-1；`tools/app-audio/check-package.mjs:19-21`；`tools/build.mjs:24-30`。
- 建议：同时检查 `audio/`、`hanzi-writer-data/`、`record/`、`legacy/` 整个目录；发布严格模式下目录缺失、不可读或检查工具失败不得静默通过。

#### m2：内存清零需要覆盖所有释放路径，且不得承诺“清除所有副本”

- 位置：方案 P2；`NativeAudioPlugin.java:70-80,112-119,133-155`；`NativeAudioPlugin.swift:63-68`。
- 建议：定义 completion/error/cancel/pause/异常路径的确定性释放顺序，再擦除仍由代码持有的临时数组；注明 Java/Swift/CryptoKit 提供者副本不可完全控制，并将其设为非阻断 best effort。

#### m3：ADR 修订应保留历史与当前实现的区别

- 位置：方案 P2；`docs/adr/ADR-0001-capacitor-native-audio.md:34-36`、`ADR-0002-full-native-audio.md:24-26`。
- 建议：用“实现勘误/后续修订”说明 Keychain/Keystore 未使用；仅在 Per-file 实际落地后修改共用密钥的当前状态，避免文档提前宣称未实现能力。

#### m4：部分性能与攻击成本措辞证据等级过高

- 位置：方案第 1 节“1 分钟 `jadx`”及第 4 节 Q3“性能完全可忽略”。
- 建议：无最小实验时分别标为 E3/E4；可写“常规反编译即可定位，具体耗时未测”和“预计开销较小，真机待测”。

### Nit

#### n1：catalog 与调试参数可记录为已审查、非阻断项

- 位置：方案第 4 节 Q4；`src/data/reading-audio.js:1-14`、`ios/App/App/NativeAudioPlugin.swift:70-75`。
- 建议：明确元数据不含密钥、DEBUG 参数不进入 Release，避免后续评审重复把它们当作已确认漏洞；无需为隐藏公开 ID 或目录名做无关重构。

#### n2：继续保留现有 ID 白名单与无 Web Audio 明文回退

- 位置：`src/platform/audio/native-audio.js:5,47-50`、`ios/App/App/NativeAudioPlugin.swift:53-58`、`NativeAudioPlugin.java:62-67`。
- 建议：加固时不要把密钥、派生结果、明文 URL 或解密字节加入插件参数/事件；资源不可用时继续明确失败。这是现有正确边界，不属于新缺陷。

## 6. 实施与复核门槛建议

建议把方案状态改为“有条件通过，待修订/实施”，按以下顺序推进：

1. 修订 B1、B2，并收窄 P1-2 的安全承诺。
2. 完成 P0-1 与最终包检查；P0-2 开启 R8，执行 Android Release 验收矩阵。
3. 完成 P1-1，或由用户明确批准降级风险；若引入 JNI，同时关闭 M3。
4. 再决定是否采用 P1-2；采用时先固定 KDF 协议和跨端测试向量，再全量重生成。
5. 完成 ADR 勘误与有限内存卫生，重新覆盖中断、快速输入、媒体/资源失败、后台恢复。
6. 由不同 Harness 或全新独立会话复核实际 diff、最终包证据和 Release 测试，再决定是否满足 Android/iOS 发布条件。

本轮没有产生任何 E1 构建或测试证据；不得把本评审的静态“可行/方向批准”写成构建通过、真机通过或攻击测试通过。

---

## 7. R2 独立复核结论（2026-12-02）

### 7.1 复核范围与证据

- 复核对象：[修订版 R2](20261202-app-audio-hardening-plan.md)，重点核对上一轮 B1、B2、M1–M3、m1–m4、n1–n2 的修订结果。
- **E2**：R2 文档已直接逐条阅读，下述“闭环”均指**方案层面的缺口已补齐**。
- **E1**：本轮无实测；未执行构建、测试、解包、反编译或真机验证。
- **E4**：R8/NDK 的实际构建与运行、最终 IPA/APK 检查、跨端 KDF 向量、真机性能及播放回归仍须实施后验证。方案写入验收要求不等于验收已经通过。

### 7.2 逐项闭环确认

| 原意见 | R2 对应修改 | 复核结论 |
|---|---|---|
| **B1：最终 IPA/APK 未纳入发布门禁** | R2 `:44-54` 将同步目录和最终构建/签名后的 `.ipa`/`.apk` 归档检查列为发布阻断项，规定 `--archive <path>`、排除目录、密文 ID/数量/长度、NDK `.so`、工具缺失与归档不可读的 fail-closed 行为。 | **已闭环（方案层）**。完整回应了“工作区通过不等于发布包通过”的问题。实施后仍须以真实归档日志取得 E1。 |
| **B2：R8/多段 Java 不能替代 NDK 后按原目标放行** | R2 `:56-70` 明确 R8 只增加定位成本、不是 NDK 等效替代；若坚持抗常规 `jadx` 目标，P1-1 是 Android Release 必选阻断项；降级必须由用户书面批准并承认残余风险。 | **已闭环（决策门层）**。两条路径及禁止过度宣称的条件均清楚，无需在 P0 开工前提前选择降级。Android 发布前必须执行其中一条。 |
| **M1：Per-file 收益被高估且协议契约不足** | R2 `:80-88` 将其降为可选纵深防御，明确静态恢复主密钥后仍可批量派生，只限制单次运行时密钥观察的影响域；固定 HMAC-SHA256、域分离与 UTF-8、原封装格式、跨端测试向量、全量重加密及禁止旧密钥静默回退。 | **已闭环（方案层）**。安全边界、优先级和迁移要求均已补齐；性能也已改为 E3 推断、E4 待测。 |
| **M2：R8 缺少 Android Release 可执行验收矩阵** | R2 `:63-66` 增加 `assembleRelease`、merged rules/mapping、调试配置、安装启动、查询、播放、取消、快速切换、前后台、无效 ID/损坏资源及无明文回退检查；`:78,104` 要求 NDK Debug/Release 回归与独立复核。 | **已闭环（验收设计层）**。矩阵可执行且覆盖关键风险；实际通过情况仍为 E4，不得提前标成 E1。 |
| **M3：NDK 缺少生成物、JNI 与失败路径工程契约** | R2 `:71-78` 限定只下沉密钥/KDF，保留 Java 解密与播放；补充 NDK/CMake/ABI、生成源隔离、strip/导出符号、`RegisterNatives` 或 JNI keep、`loadLibrary`/JNI/空密钥失败路径及播放回归。 | **已闭环（方案层）**。范围控制和工程契约均已达到可实施粒度。 |
| **m1：排除目录与严格模式不完整** | R2 `:46-54` 覆盖 `audio/`、`hanzi-writer-data/`、`record/`、`legacy/` 整个目录，发布默认 `--strict-sync`，目录缺失/不可读、工具失败与数量不符均失败。 | **已闭环**。 |
| **m2：清零生命周期与能力边界不清** | R2 `:95-97` 将其设为非阻断 best effort，说明内部副本不可完全控制；要求 completion/error/cancel/pause/异常路径先停止并释放播放器再清零，不假设 `release()` 自动调用 `close()`，并要求取消/快速切换回归。 | **已闭环（方案层）**。实施时仍应遵循上文 `3.5` 对其他临时明文缓冲区的审计要求，但无需重开方案问题。 |
| **m3：ADR 历史与当前实现需区分** | R2 `:92-94` 采用“实现勘误/后续修订”，保留 ADR 原文；ADR-0002 的共用密钥描述仅在 P1-2 实际落地后修改。 | **已闭环**。 |
| **m4：攻击耗时与性能措辞证据过高** | R2 `:13,23` 明确本轮无攻击实测、具体耗时未测；`:83,88` 将派生安全关系标为 E2/E3，性能写为预计极小 E3、实施后 E4 补测。 | **已闭环**。原先过强措辞已删除。 |
| **n1：catalog、DEBUG 参数与资源命名应记录为非阻断项** | R2 `:29-32` 集中记录元数据不含密钥/明文、DEBUG 参数不进入 Release、资源命名及 ID 正则不构成边界突破，并明确不做无关重构。 | **已闭环**。 |
| **n2：保留 ID 边界与无明文回退** | R2 `:15-18` 保留现有 ID-only 桥接边界，`:66,77` 要求无效/损坏资源明确失败且不得回退明文；NDK 范围不要求改变 JS 插件参数或事件。 | **已闭环**。实施不得新增密钥、明文 URL 或解密字节接口。 |

**汇总：上一轮 2 个 blocker、3 个 major、4 个 minor、2 个 nit 均已在 R2 的方案/决策/验收设计层面闭环。本轮未发现新增 blocker 或 major。**

### 7.3 最终实施结论

**R2 复核通过，可以进入实施。**

- P0-1、P0-2 可按 R2 第 4 节直接开工。
- P1-1 应按工程契约实施，或在 Android Release 前取得用户明确的书面降级批准；该选择不阻塞 P0 开工，但阻塞按原目标发布 Android。
- P1-2 是可选项，不应扩大为首轮必做范围；若采用，必须先落测试向量和全量重加密方案。
- P2 可随对应实现收尾，不能提前把待落地的 R8/NDK/Per-file 能力写成已完成。

实施时有两点仅需保持语义清晰，不构成新的方案阻断：

1. R2 `:66` 的“前后台切换暂停与恢复”应与现有 `handleOnPause()` 的**停止/取消**语义对齐；验收重点是后台取消、回到前台后状态一致且可重新播放，不应无意中新增自动续播需求。
2. 所有检查、构建和设备结果必须分别记录命令/日志、测试对象（Debug/Release、模拟器/真机）和实际计数；未执行项目继续标 E4。

**本结论仅批准方案进入实施，不批准发布，也不表示任何安全或回归验收已经实测通过。** 各阶段代码完成后，仍须按 R2 `:104` 由独立会话/不同 Harness 复核实际 diff、最终归档检查证据及 Release/真机结果。
