最终结论：不通过

# T-0025 M0 + Flutter 工程骨架独立评审

- 评审者：Claude/ark-code-latest（独立会话，非 Owner `Doubao/doubao`）
- 日期：2026-12-04
- 依据：`tmp/m0-review-facts.txt`、`docs/Flutter重写方案.md` 第 3/5 节、`docs/仓库结构评估.md` 第十节、`AGENTS.md`、`docs/issues/ISS-0006...` 及所引工程配置。
- 证据边界：本轮未执行测试或构建；运行结果采用材料中的 E1，SDK 默认值采用摘录的 Flutter 源码（E2）。干净克隆、Android/iOS 原生构建和脚本故障注入均为 E4，不能视为已验证。复核期间读取了最新 T-0025、T-0026，任务归属与测试记录以其最新内容为准。

## 必须修正后才能通过

### 1. Android namespace 与既定方案冲突

`app/android/app/build.gradle.kts:8` 将 `namespace` 设为 `com.forceorigin.bishun`，`:19` 将 `applicationId` 设为同值。后者正确，但前者不符合既有决策：

- `docs/Flutter重写方案.md:124` 明确写着旧 Android `namespace` 仍是 `net.icomes.bishun`，“套模板时不可误改”。
- `AGENTS.md:21` 要求不要把 `applicationId` 与 `namespace` 混改。
- 旧工程实测配置也是 `namespace "net.icomes.bishun"`、`applicationId "com.forceorigin.bishun"`（E2）。

这不是“新旧 applicationId 不同”的问题：applicationId 保持不变，才符合覆盖安装与签名兼容的讨论；namespace 主要影响 `R`/`BuildConfig` 和原生代码包名，不能把二者当成同一个 ID 一起替换。

处理方式二选一：

1. 按现方案恢复 `net.icomes.bishun`，并同步处理 `app/android/app/src/main/kotlin/com/forceorigin/bishun/MainActivity.kt:1` 的 package/目录及任何原生引用，随后重新执行 `flutter analyze` 和至少一次 Android 构建验证；或
2. 如果确实要在新 Flutter 工程中把 namespace 规范化为 `com.forceorigin.bishun`，先取得明确决策，更新方案与任务 scope，并说明这是有意变更而非模板默认值。现有材料没有给出该授权。

### 2. T-0026 对 namespace 的验收判断错误，T-0025 仍有过时表述

复核期间已新增 `docs/tasks/T-0026-flutter-scaffold.md`，其 `:8-10` 明确覆盖 `app/`，所以 Flutter 骨架现在有独立任务归属，不再构成“完全没有 scope 的越界新增”。但：

- `docs/tasks/T-0026-flutter-scaffold.md:33` 把 Android namespace/applicationId 同为 `com.forceorigin.bishun` 判为“符合 AGENTS”，`:45` 又把“标识与最低版本与方案一致”整体判为通过。该判断与必须修正第 1 项冲突；在 namespace 解决前，验收②不能通过。
- `docs/tasks/T-0025-m0-baseline-freeze.md:22` 仍写“本机目前也没有安装 Flutter SDK”，与同卡 `:66` 及 T-0026 的实测环境矛盾。应把 `:22` 改成 M0 开工时的历史说明，或删除 SDK 现状断言。

此外，T-0025 scope 列出的 `docs/handoffs/20261204-doubao-T-0025-m0.md` 在评审时仍不存在。`AGENTS.md:29` 要求会话结束前写交接；提交前需补齐未提交文件、验证证据、临时文件及遗留进程说明。

### 3. “差异检测能力自证”超过现有证据

`docs/tasks/T-0025-m0-baseline-freeze.md:55` 与 `:61` 只提供了相同目录上的成功运行证据：

- E1 仅证明 `npm run app:parity` 在当前一致的三处产物上退出 0，并打印两个 ✓。
- 没有故障注入或历史旧包复现，因而没有实际证明 `missing-in-native`、`content-differs`、`extra-in-native` 三条输出路径都会按预期报告差异。
- “自证”一词不成立；代码静态审查可以确认这些分支存在，但不能替代运行验证。

应增加一个不触碰真实 `web/dist-app` 和 `capacitor/` 产物的小型 fixture/负例测试，分别验证缺失、内容不同、native 多余文件及目录缺失；或者把 `:61` 改为“静态检查具备三类分支，尚未用差异样本实测”，并将验收①限定为“脚本在当前树上可运行”。若 M0 要宣称差异清单已验收，应选择前者。

## 对五个指定问题的逐项回答

### 1. parity 脚本的漏报与性能

文件：`web/tools/check-app-sync-parity.mjs`。

- **目标目录不存在：已处理。** `:76-80` 返回 `missingDir`，`:111-115` 打印失败并令退出码为 1。
- **dist-app 自身不存在：未做可读的诊断处理。** `compare` 在 `:79` 直接调用 `walk(DIST)`，没有先检查 `DIST`；`:128` 的 `--report` 也会再次直接遍历。结果通常是未捕获的 `ENOENT`，不是统一的“目录不存在”差异清单。它仍会非零退出，因此不是假绿，但应补显式检查和修复提示，尤其是在没有 `web/dist-app` 的干净克隆中。
- **native 独有文件：基本覆盖。** `:59`、`:80` 只排除根级 `cordova.js`、`cordova_plugins.js`，`:91-93` 报告其余所有额外文件。白名单路径由完整相对路径匹配，不会误排除嵌套同名文件；但这两个注入文件本身完全不做内容校验，报告“一致”时必须保留这个前提。
- **内容不同：已覆盖。** `:87` 对同名文件逐文件计算 SHA-256，不依赖 mtime 或大小。
- **空文件：按内容正确处理。** 一边为空、另一边非空会因哈希不同而报 `content-differs`；两边都为空则会通过一致性比较。该脚本只证明“三处相同”，不证明 index.html 或清单非空、可解析或有效。
- **符号链接/文件类型：存在漏报。** `:63-66` 除目录外都当作普通相对路径，`:72` 读取时跟随链接。普通文件与指向相同字节的符号链接会被判为一致；类型漂移不会报告。损坏链接或指向目录的链接可能抛出异常并非零退出。若 M0 只关心 Web 资源字节，可明确声明不比较 mode、链接类型和空目录；若要求完整目录等价，则需用 `lstat`/Dirent 类型并将类型纳入比较。
- **大小写：按当前相对路径字符串可检出。** 两端放入 `Set` 后以精确名称比较；`Foo.js` 与 `foo.js` 会形成 missing/extra，而不会被当作同一文件。APFS 默认不敏感并不使这段字符串比较忽略大小写；在大小写敏感文件系统上同样成立。这里可能因平台语义出现报告形式差异，但未见因大小写折叠而静默通过的问题。
- **性能：数量级可接受，但未实测。** 9,925 个文件、两个 target，约需近 4 万次文件打开/读取；SHA-256 对这些 Web 资源和字形 JSON 的计算量很小，主要成本是同步 I/O 与逐文件系统调用。作为手动或低频发布门禁，E3 判断可接受；若要放入每次提交的 hook，应先记录实测耗时。`--report` 还会再次哈希 JS bundle，但数量远小于全量文件，不是主要问题。

### 2. T-0025 是否如实反映 M0

- 验收②有先前四项 `git check-ignore` 探针及真实忽略清单支持；验收③记录了起算 HEAD、文件数和产物哈希，形式上满足方案 `docs/Flutter重写方案.md:162`。
- 验收①只完成“可运行并报告一致”，差异输出能力尚无负例 E1，见必须修正第 3 项。
- `:33` 的“三处产物完全一致”应继续限定为“除两个 Capacitor 注入文件外，业务产物一致”；`:34` 已给出该例外，因此不属于隐瞒差异，但首句单独引用时容易误读。
- `:32` 的“工作区干净”只能指 `aa6cb02` 开工前状态。评审材料中的当前工作区有未提交修改和未跟踪文件，`aa6cb02` 也不包含本轮检查脚本/任务卡。它是**起算提交**，不是冻结本轮成果的最终提交；提交后应补记实际评审通过的提交哈希，或明确区分两者。
- 方案 M0 产出②还提到复核 R1 的 `--refs-dir` 全链路修复（`docs/Flutter重写方案.md:161`）。任务卡没有对应复核记录；若直接沿用 T-0024 的结论，应引用对应提交、评审或交接证据，否则不能声称本卡覆盖了 M0 全部产出。
- 任务卡没有声称“当前一致将永久保持”，也没有证据显示已接入 CI 或自动同步 hook。准确说法是：**当前恰好一致，并新增了一个按需运行的手动一致性检查工具；尚未建立自动防漂移机制。**
- `tmp/m0-review-facts.txt:428` 已明确写出“测试通过但进程不退出，见 ISS-0006”，不是把它含糊记成普通通过。`docs/tasks/T-0026-flutter-scaffold.md:38,47` 也已保留同一限定，并把“可作为门禁”判为未达成。ISS-0006 还说明没有正常退出码且进程需清理。可接受的记录是“日志出现 `All tests passed!`，测试断言执行完成；`flutter test` 未自行退出，不得记作 CI 命令通过”。交接中仍应记录残留进程是否已清理。

### 3. Flutter 配置核对

- iOS：`app/ios/Runner.xcodeproj/project.pbxproj:363,491,543` 均为 `IPHONEOS_DEPLOYMENT_TARGET = 15.0`；Runner 三个配置的 `PRODUCT_BUNDLE_IDENTIFIER` 在 `:387,569,592` 均为 `com.forceorigin.bishun`。这部分与旧壳及方案一致。
- Android applicationId：`app/android/app/build.gradle.kts:19` 为 `com.forceorigin.bishun`，正确；namespace 问题见必须修正第 1 项。
- Android SDK：`:9,22-23` 使用 Flutter 扩展默认值。追加的 SDK 源码摘录给出 compile 36、min 24、target 36，与旧工程 `capacitor/android/variables.gradle:2-4` 的 24/36/36 一致。因此**在 Flutter 3.47.2 下当前解析值正确**；但它们没有在应用工程中显式固定，升级 Flutter 后可能变化。若要求可重复构建，应记录工具链版本，或显式写死这三个值。
- `flutter analyze` 有 E1 成功记录；`flutter test` 只有“断言完成、进程挂起”的证据。`flutter doctor` 还报告 iOS Simulator 未安装、Android licenses 未接受，故双端原生构建、模拟器/真机运行均仍属 E4，不能由 analyze/test 推定通过。

### 4. Gradle wrapper 被忽略的风险与处理

`app/android/.gitignore:275,278-279` 忽略 `gradle-wrapper.jar`、`gradlew`、`gradlew.bat`；材料的忽略清单也确认三者均被忽略，而拟跟踪清单只有 `gradle-wrapper.properties`。因此若按当前规则提交，**干净克隆一定没有这三个文件，直接执行 `app/android/gradlew` 或使用 wrapper jar 不可复现**。

但目前不能进一步断言“`flutter build apk` 必然失败”：Flutter 工具是否会自动重新生成 wrapper、是否另有调用路径，尚未用对应 Flutter 源码或干净克隆实验证实。因此应表述为“已确定的 wrapper 缺失风险；是否影响 Flutter 命令构建为 E4”，而不是把猜测写成结论。`docs/tasks/T-0026-flutter-scaffold.md:36,51` 已如实登记这一 E4 遗留，没有宣称干净克隆构建已通过；提交前可将其保留为明确遗留项，但若本次要宣布骨架“可构建”，则必须先关闭它。

建议优先采用可验证、可重复的处理：

1. 从 `app/android/.gitignore` 删除或反向豁免这三条规则；
2. 只显式加入 `app/android/gradlew`、`app/android/gradlew.bat`、`app/android/gradle/wrapper/gradle-wrapper.jar`，保留已跟踪的 `.properties`；
3. 在干净克隆或等价的“仅拟提交文件”副本中验证三个文件存在，并运行 `./gradlew --version` 与 `flutter build apk --debug`（后者从 `app/` 执行，Gradle 工程操作仍限定 `app/android`）。

若 Owner 决定继续遵循 Flutter 模板默认忽略规则，则必须提供另一项 E1：在无 `local.properties`、无未跟踪生成文件的干净克隆中，`flutter pub get` 后 `flutter build apk --debug` 成功，并说明 wrapper 是由哪一步重新生成；同时接受干净克隆不能直接使用 `./gradlew` 的限制。不能仅凭本机已有这三个被忽略文件的构建成功来排除该风险。

### 5. 越界、评审、暂存与 tmp

- `package.json`、`web/package.json` 和 `web/tools/check-app-sync-parity.mjs` 属于 T-0025 scope；未见修改 Web 业务源码的证据。`app/` 已由复核期间新增的 T-0026 `:8-10` 明确纳入 scope，因此不再认定为无授权越界。ISS-0006 是测试挂起缺陷的建档文件，应随 T-0026 或后续相关提交明确纳入路径。
- Owner 为 Doubao，本评审来自不同会话，不存在 Owner 自评。T-0025 与 T-0026 的 reviewer 字段在评审时均为空；评审方分别填写为 `Claude/ark-code-latest`。按“只提交评审文件”的要求，两个任务卡的字段修改均不纳入本次评审提交。
- 材料中的 Git 状态及提交前状态显示两个 package 文件为未暂存修改，其余为未跟踪；没有已暂存的杂项文件。但历史上具体执行过哪些 `git add` 无法由状态快照证明，只能说未见 `git add -A`/`git add .` 的结果证据。本次评审提交只使用明确的评审文件路径。
- `tmp/m0-review-facts.txt`、测试日志等位于既定忽略目录 `tmp/`，未出现在待提交清单中，作为评审证据暂存符合目录约定。最终仍应按交接说明保留哪些日志、删除哪些临时文件，以及 ISS-0006 相关挂起进程是否已清理；不能把“文件在 tmp 且未跟踪”当成清理义务已经完成。

## 复审所需最小材料

1. namespace 的修正或明确授权及对应配置/构建证据。
2. 修正 T-0025 `:22` 的过时 SDK 表述，并在提交后补记最终基线提交；T-0026 需同步修正 namespace 验收结论。
3. parity 三类差异的负例 E1，或将“自证”改为与证据相符的静态说明。
4. wrapper 的显式跟踪决定，或干净克隆 Flutter 构建成功的 E1。
5. 补齐交接、reviewer、tmp/进程清理记录；提交前检查 staged diff 与 whitespace。
