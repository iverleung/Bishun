# 独立评审：T-0024 与最近两个提交

- 评审对象：`efdff51`、`3a0ef0b`；T-0024、ISS-0004、结构说明/评估、Flutter 方案 v0.4 及两份 Claude 评审
- 作者：Doubao/doubao；评审者：Claude Code（独立会话，非 Owner）
- 结论：**不通过**。A5 的“逻辑 ID 不变、外部目录可用”尚未完整实现；`efdff51` 的 README 还包含该提交快照中不存在的 ADR 与 npm 脚本。A0 在 Flutter 工程创建前也需补齐若干生成态/签名路径。
- 证据口径：**E1**＝本次直接读取仓库或 `git show` 核验；**E2**＝源码、Git 路径语义与既有文档静态核验；**E1-Owner**＝交接中作者声称的实测，本次未独立复跑；**E4**＝未验证推断。

## 一、阻断级问题

### B1. `--refs-dir` 只接通了一半，XLSX 逻辑 ID 反而发生漂移

**位置：** `tools/proofread-textbooks.py:17-20,125-132,250,268,314`；`tools/prepare-textbook-pilot.py:17-21,87`；`resources/textbooks/proofread-corrections.json:5-18`。  
**等级：blocker；E2。**

1. PDF 的 `source.file` 仍硬编码为 `refs/<书名>.pdf`（`proofread-textbooks.py:132`），这部分符合“逻辑 ID 与物理位置无关”。但 workbook 常量已从旧的 `refs/<xlsx>` 改为裸文件名（`:17`），而 `build_outputs()` 直接把它作为 `sourceHashes` 的键：

   ```python
   source_hashes = {WORKBOOK: file_hash(ROOT / WORKBOOK)}
   ```

   因而新输出的键会变成 `<xlsx>`，现有 corrections 的键则是 `refs/<xlsx>`（`proofread-corrections.json:6`）。这会改变整个 corrections 文件哈希，并影响 `tools/check-textbooks.mjs:20-23,35,40` 所校验的哈希链。所谓“`sourceHashes` 键仍为字面 `refs/...`”只对 PDF 成立，对 XLSX 不成立。

2. 外部目录只用于 `proofread()` 的初次 workbook/PDF 读取（`:125,130,132`）。后续仍有三处物理路径写死 `ROOT`：
   - `:250` 从 `ROOT / WORKBOOK` 读 workbook 并计算哈希；
   - `:268` 再次打开 `ROOT / source['file']`，即仓库内 `refs/...pdf`；
   - `:314` 再次从 `ROOT / WORKBOOK` 打开 workbook。

   所以当仓库内 `refs/` 被移走后，即使外部备份能完成前面的表格比对，`build_outputs()` 仍会失败。默认无参数调用也不再等价：只要越过当前 row 49 的既有错误，就会在后续阶段找不到 `ROOT/<裸 xlsx>`，并产生上述错误逻辑键。

3. `tools/prepare-textbook-pilot.py` 也直接使用 `proof.WORKBOOK` 和 `ROOT / path`（`:17-21,87`），没有接收或传播 `--refs-dir`。因此“教材重建可使用外部备份”的口径目前不成立；至少不能在文档中暗示该调用链已参数化。

4. 交接只证明脚本从外部目录读到了 workbook/PDF，随后即在 row 49 失败（`docs/handoffs/20261204-doubao-T-0024.md:56`）。执行流尚未到达 `:250`、`:268`、`:314`，因此该 E1-Owner 证据**不能证明完整输出生成、`--check` 或旧无参数调用安全**。

**建议：** 分离“逻辑来源 ID”和“物理文件名”，例如保留 `WORKBOOK_ID = 'refs/<xlsx>'`，另设 `WORKBOOK_NAME`；所有实际 I/O 统一从解析后的 refs 根目录读取，所有 `sourceHashes` 统一使用 `refs/...` 逻辑键。若教材准备脚本也属于 A5 的完整使用场景，应给它相同的目录参数或统一环境配置并传递到 `proofread()`。补一个不依赖完整 PDF 解析的测试，覆盖输出键不变、外部目录全程可读、无参数默认路径和 `--check` 不写文件。

### B2. `efdff51` 提交的 README 在该提交快照内引用不存在的 ADR 和 npm 脚本

**位置：** `README.md:87-103`；提交材料 `tmp/review-material-1.txt:105-123`；`package.json:13-18` 是工作区中他人尚未提交的对应改动。  
**等级：blocker（提交完整性）；E1。**

直接核验 `efdff51:package.json`，其中只有 `app:build`、`app:audio:check`，没有：

- `app:build:readings`
- `app:audio:check:readings`
- `app:build:saved`
- `app:build:full`

但同一提交的 `README.md:93-99` 已要求用户运行它们。`README.md:89` 链接的 `docs/adr/ADR-0003-optional-app-reading-audio.md` 在 `efdff51` 中不存在；`git show` 明确返回 “exists on disk, but not in efdff51”。它目前只是工作区未跟踪文件。

这说明 README 中属于 T-0022/T-0023 的内容被带进了 T-0024 提交，而依赖的 package/ADR 没有一起提交。作者工作区中的 `npm run docs:check` 通过，可能依赖了这些未提交/未跟踪文件，不能证明 `efdff51` 或 `3a0ef0b` 的干净提交树完整。`tools/check-doc-links.mjs:19-29` 会检查实际文件存在性，因此该 ADR 链接在干净提交树中无法解析。

**建议：** 将 App 可选功能的 README 段落留给对应 T-0022/T-0023 提交，或把 ADR、脚本、实现与测试作为同一经过验证的变更集提交。T-0024 只保留目录归属表及结构说明，避免把在制他人改动混入结构提交。

## 二、`.gitignore`：多层 `build/` 与指定生成文件正确，但覆盖不完整

**位置：** `.gitignore:68-89`；对照 `docs/仓库结构评估.md:86`、`docs/Flutter重写方案.md:121,162`。  
**等级：major（创建 Flutter 工程前应修）；E2。**

### 已正确的部分

- `app/android/**/build/` 中的 `**/` 可匹配零层或多层目录，因此同时覆盖 `app/android/build/`、`app/android/app/build/` 及更深层模块的 `build/`，并非只覆盖某一固定层级。该规则相对当前 `.gitignore` 所在根目录锚定，作用范围正确。
- `app/ios/Flutter/Generated.xcconfig` 与 `app/ios/Flutter/flutter_export_environment.sh` 正是 Flutter iOS 工程生成的位置；`app/ios/Flutter/ephemeral/` 也已覆盖。
- 以下应跟踪文件均不会被现有规则误伤：
  - `app/pubspec.lock`：无忽略规则；
  - `app/ios/Podfile.lock`：无忽略规则；
  - `app/android/gradle/wrapper/gradle-wrapper.jar`：没有全局 `*.jar` 或 wrapper 忽略；
  - `app/ios/Runner.xcodeproj/project.pbxproj`：无忽略规则。
- `app/assets/pack/` 只忽略规划中的二进制产物目录，不会反向忽略上述 lockfile 或工程文件。当前该目录尚无文件（E1 Glob 无结果）。

### 实际缺口

1. **iOS 依赖生成目录：** 没有 `app/ios/Pods/` 和 `app/ios/.symlinks/`。Flutter 使用插件并执行 CocoaPods 后，两者都会产生大量不应提交的文件。`docs/Flutter重写方案.md:121,162` 明确把 `app/ios/Pods` 列为必须命中的验收项，但当前 `.gitignore` 不会命中。
2. **嵌套 Android `.cxx`：** 只有 `app/android/.cxx/`（`:75`），不覆盖常见的 `app/android/app/.cxx/`；旧壳就使用 `android/app/.cxx/`（`:49`）。建议改为 `app/android/**/.cxx/`，或至少显式增加 app 模块路径。
3. **嵌套签名材料：** `app/android/*.jks`、`*.keystore`（`:79-80`）只覆盖 `app/android/` 直属文件，不覆盖 `app/android/app/` 等子目录。若按 Android 常见方式放在 module 下，仍可能被 `git add`。建议使用 `app/android/**/*.jks`、`app/android/**/*.keystore`；`key.properties` 也可同样覆盖嵌套位置。
4. A0 文档提到的 `app/ios/DerivedData/` 未加入；若团队统一把 DerivedData 放到 `tmp/`，可不加，但应把“自定义缓存一律放 `tmp/`”写成明确约束，而不是在 A0 清单中声称已覆盖。

**建议：** 在 `flutter create app` 前补齐上述规则，并用正例和反例执行 `git check-ignore`：Pods、`.symlinks`、`app/.cxx`、module 下 JKS 应命中；四类 lockfile/wrapper/pbxproj 应不命中且可跟踪。不要笼统忽略 `pubspec.lock` 或 `Podfile.lock`。

## 三、结构说明、评估与 A3

### 3.1 A3 撤销论证成立，但恢复前置条件还需写成可执行验收

**位置：** `docs/仓库结构评估.md:93-99`；`docs/仓库结构说明.md:25-33`；`package.json:33-34`；`tools/check-audio.mjs:5-16`；`tools/check-reading-audio.mjs:15-40`；`tools/check-textbooks.mjs:20-40`；`tools/character-capabilities/check-overlays.mjs:7-11`。  
**等级：结论正确；E2。**

`prebuild` 只生成字符数据并运行检查，不重新生成读音/笔画音频、教材和能力包；这些检查直接读取被跟踪产物。因此，若提交删除三个生成目录的跟踪，干净克隆会缺少文件并在检查阶段失败。`git rm --cached` 也不会删除历史 blob，普通克隆仍需下载历史，不能实现“仓库立刻变轻”。撤销 A3 的核心论证成立。

需要保留一个边界：外部备份本身不等于干净克隆可构建。未来即使有备份，也必须有明确的恢复命令、校验和以及 bootstrap 验收；否则停止跟踪后仍会失败。评估 `:99` 已提到这一前置条件，建议在阶段 B 任务卡中把“新克隆自动或按文档恢复并通过 `npm ci && npm run prebuild`”写成硬验收。

### 3.2 教材“可从 resources 重新生成”的表述过强

**位置：** `docs/仓库结构说明.md:14-20,29-30`；`tools/prepare-textbook-pilot.py:15-21,100-106`；ISS-0004。  
**等级：major；E2。**

`resources/textbooks/pilot-v1/` 是未哈希的教材源书 JSON，但现有 `prepare-textbook-pilot.py` 并不是只从这些 JSON 生成公开文件：它先校验 `refs/` 原始 XLSX/PDF，再调用 `proofread()`，重新构建内存数据并覆盖 resources 与 public。当前该链路又被 ISS-0004 阻断。因此：

- `public/textbooks/` 的 22 个文件可由脚本生成，这一点成立；
- 但“可从 `resources/` 重新生成”应改为“可由原始 XLSX/PDF、corrections 与脚本重新生成；仅有 `resources/` 或仅有外部备份尚需确认恢复路径”；
- 能力包“可从 resources + 裁定重新生成”也应指出具体生成命令及当前可运行性，不能只凭目录性质保证。

### 3.3 外部备份状态的文字自相矛盾

`docs/仓库结构说明.md:18` 称 `pinyin-record/`“忽略、未备份入库”，同文件 `:41` 又说已完成仓库外全量备份。若“未备份入库”意为“未备份到 Git”，应直接写“未入 Git，已外部备份”；否则会被读成尚未备份。  
**等级：minor；E2。**

### 3.4 数字需标明统计时点与口径

- `docs/仓库结构评估.md:30,52` 的 docs 161/172 是评审基线 `f9fff79` 的快照，评审原文已在 `docs/reviews/20261204-claude-structure-review.md:19` 标明。T-0024 又新增多份文档，第九节仍写“当前 161”，容易被当成提交后的现值。建议统一写成“`f9fff79` 时 161；T-0024 后需重新统计”。**minor；E1/E2。**
- 字形目录除 9,574 个字形 JSON、2 个清单外，还有 `ARPHICPL.TXT`、`SOURCE.txt`（`docs/仓库结构评估.md:38`；本次 Glob 已见四者）。Flutter 方案 `:40` 的 9,578＝9,574＋4 是更完整的文件数口径；结构表若只列 JSON，应明确“另有 2 个文本文件”，避免被理解为目录全部内容。**minor；E1。**
- 读音 v1 数量有口径差异：评估 `:39` 写 173 个 MP3，而 `public/audio/readings/v1/manifest.json` 中只有 170 个 `url` 条目，`README.md:71` 也写“v1 的 170 段”。若 173 包含 3 个未入 manifest 的磁盘文件，应明确“目录内 173 个 MP3，其中清单收录 170 个”；否则应修正为 170，并相应复核 1,711/1,708 的总数。当前不能仅凭 manifest 判定目录总数错误，但文档必须消除这一疑问。**minor；E1/E4。**
- 教材“22 个总文件、index 引用 12 个当前版本”与当前目录及 `resources/textbooks/pilot-v1/index.json:4-100` 一致；12 个 `bytes` 字段相加为 **1,680,168**，与 Flutter 方案 `:83` 一致。旧 hash 文件为 10 个。**E1。**
- `pubspec.lock` 等 Git 跟踪结论见第二节，未发现误伤。备份的 14/14、3,005/3,005 校验仅见于交接与结构评估（`docs/handoffs/20261204-doubao-T-0024.md:55`、`docs/仓库结构评估.md:185,189`），本次未读取外部备份或校验清单，标记为 **E1-Owner，未独立复核**。

## 四、四份方案/评审之间仍存在的口径矛盾

### 4.1 “环境变量”并未实现

`docs/仓库结构评估.md:91` 与 `docs/Flutter重写方案.md:235` 都写“`--refs-dir` / 环境变量”，实际 `tools/proofread-textbooks.py:332-342` 只实现 `--refs-dir`，没有读取环境变量。保留参数即可，但应删除“环境变量”或补齐实现。**major 文档失真；E2。**

### 4.2 阶段 B 触发条件仍有两套

- `docs/仓库结构评估.md:172`、`docs/Flutter重写方案.md:236`：旧壳度过迁移与回滚窗口 **且** Web 是否继续维护已有结论。
- `docs/Flutter重写方案.md:194`：旧壳“原地保留到过审，过审后移入 `mobile-legacy/`”，只以过审为条件，遗漏回滚窗口和 Web 归属结论。

后者应改为与第八节相同的双条件，或明确“过审”只是最早可开始评估的时间而非自动搬迁触发点。**major；E2。**

### 4.3 M0 与已完成的 A0/A2 状态重复、部分验收当前必失败

`docs/Flutter重写方案.md:160-162` 仍把“补 `app/` 忽略规则”和“阶段 A 按选择执行”列为 M0 产出，但 `docs/仓库结构评估.md:176-185` 与 T-0024 已将 A0/A2/A4/A5 标为完成。与此同时，M0 要求 `app/ios/Pods` 被忽略，而当前规则不满足。建议把 M0 拆成“复核并补齐 T-0024 遗留项”和真正剩余的基线冻结，避免重复执行或将已完成事项再次排期。**minor/major；E2。**

### 4.4 周数加总与 6–8 周不一致

`docs/Flutter重写方案.md:156` 称总计 **6–8 周**，但 `:160-180` 的 M0–M5 为：

- 下限：0.5＋1＋1.5＋1＋1.5＋1.5＝**7 周**；
- 上限：0.5＋1＋2＋1＋1.5＋2＝**8 周**。

即里程碑加总为 **7–8 周**，不是 6–8 周。若 6–8 周不含已完成的 M0，应明确口径。另 `:189` 把“全量逐字段等价”指向“M1 验收④”，实际是 `:166` 的③；④是非整数坐标反例。**minor；E2。**

### 4.5 D5 只有引用，没有决策条目；旧数据迁移也仍有相反表述

- `docs/Flutter重写方案.md:3` 与 `:198-205` 明确只有 **D1–D4**，但 `:261` 写“列为决策 5 / 决策 5”。评审要求的 approved 产品约束对齐并未真正落成 D5。`docs/product/capacitor-app.md:20` 仍要求保持现有 Web 部署且不做无关目录重构。
- D4 选择“公开 Web 可部署”（`Flutter重写方案.md:205`），M5 `:182` 却仍保留“若审核期不部署 Web”的条件；应明确 D4 是否覆盖审核期，以及 association 文件由何处托管。
- 风险 5 `:192` 仍以“旧数据不迁移要写死”开头，与 D3“旧数据迁移”及 `:219-228` 的选定方案冲突。应改写为“不迁移/迁移失败的边界与回退”。
- D3 要求旧壳先发 1.0.1 导出桥（`:221,226`），但 M0–M5 没有对应旧壳发布/验证任务，也没有纳入版本号递增工作。评审 `:60` 提出的 build/versionCode 规则仍未进入发布验收。

以上均为方案一致性问题，**major**；不表示 D1–D4 的产品决策本身已获 approved 产品文档确认。

### 4.6 非整数坐标与“全量入包即报错”需澄清

`docs/Flutter重写方案.md:74,166` 一方面要求 9,574 条全部入包并逐字段等价，另一方面要求遇到非整数坐标立即报错，同时把 `斃`、`薰`、`鱻` 称为非整数坐标样本。若这些现有记录确含非整数坐标，两条验收无法同时满足；若它们只作为“必须拒绝”的负例，则应明确“全量正例中不得含非整数；这些字用于构造失败测试”。本次未逐字解析确认，标 **E4**，需在 M1 前用数据统计裁决。

## 五、README / AGENTS 的命令、目录与签名警告

### 5.1 `cap:*` 命令名错误

**位置：** `README.md:9`、`docs/仓库结构说明.md:47`；`package.json:19-21`。  
**等级：major（文档命令不可执行）；E2。**

仓库没有 `cap:sync`、`cap:open:ios`、`cap:open:android` 脚本。实际脚本是：

- `npm run app:sync`（先执行 App 构建，再 `cap sync`）；
- `npm run app:ios`（`cap open ios`）；
- `npm run app:android`（`cap open android`）。

也可使用 `npx cap sync`、`npx cap open ios|android`。`AGENTS.md:16` 写的是裸 `cap sync`／`cap open`，作为 Capacitor CLI 概念命令成立，但最好同样写成 `npx cap ...`，避免读者寻找不存在的全局 `cap`。

`README.md:11` 与 `capacitor.config.json:4` 的 `webDir: dist-app` 一致；根 `ios/`、`android/` 是当前 Capacitor 工程也与 `package.json:19-21` 一致。**此部分正确。**

### 5.2 applicationId / namespace 正确；“同 ID 覆盖安装”需补签名前提

`AGENTS.md:19` 与 `docs/Flutter重写方案.md:124` 对 Android `applicationId = com.forceorigin.bishun`、`namespace = net.icomes.bishun` 的区分符合 `android/app/build.gradle:4,14`；iOS bundle ID 也为 `com.forceorigin.bishun`（`ios/App/App.xcodeproj/project.pbxproj:392,413`）。

但“同一 App ID 会覆盖安装”过于绝对：iOS/Android 还要求签名身份/证书兼容，Android 签名不一致时通常不能直接更新。建议改成“**同 App ID 且签名兼容时**会覆盖升级，不能并排安装；签名或 Team 变化可能导致升级失败，卸载会清除数据”。`AGENTS.md:18` 只写 Xcode `-project`，而 CocoaPods 工程可能必须使用 `-workspace`，建议与 `README.md:15` 一样写成按实际工程选择 `-project` 或 `-workspace`。**minor；E2。**

## 六、T-0024 验收、交接与 ISS-0004

### 6.1 验收项并非一一对应，且 A5 勾选过早

**位置：** `docs/tasks/T-0024-structure-isolation.md:34-42`；`docs/handoffs/20261204-doubao-T-0024.md:49-56`。  
**等级：major；E2。**

- `:39` 已勾选“`sourceHashes` 键仍为字面 `refs/...`”，但 XLSX 键实际变成裸文件名，见 B1。此项应修复后再勾选，不能仅凭 PDF 键或 row 49 之前的执行证据通过。
- `:39` 的“外部备份参数路径生效”只得到部分证明；`:56` 明确在早期失败，未覆盖后续物理路径与 `--check` 比较。
- `:38` 的 pinyin-record 3,005 文件校验在 `:55` 的“验证结论”中没有对应命令/结果；只在已完成事项 `:9` 和结构评估 `:189` 有结论性陈述。属于证据追踪缺口，不据此断言备份失败。
- `:36` 的四条 ignore 探针与 `:51` 一一对应；按路径规则推断，这四条核心路径能命中。`docs:check` 与 `git diff --check` 也有 `:40` 对 `:53` 的对应关系，但如 B2 所述，工作区结果不能替代干净提交树验证。
- `:41` 独立复核仍未勾选、`:6` reviewer 仍为“待独立会话复核”。本评审可作为复核输入，但未改任务卡。

### 6.2 提交后任务/交接状态过时

`docs/tasks/T-0024-structure-isolation.md:4,23,46` 仍写 `in-progress`、“不提交 Git”“当前不提交”；交接 `docs/handoffs/20261204-doubao-T-0024.md:15` 仍写“最后一次提交 `f9fff79`（未创建新提交）”。这些描述在 `efdff51` 已存在后均已过时。`docs/Flutter重写方案.md:3` 的“未动任何代码、未提交”也与 `3a0ef0b` 提交事实不符。  
本次不判断后续提交是否另行获得用户授权；仅指出提交后应更新状态，避免下一个 Agent 误判 HEAD 和未提交范围。**minor/process；E1。**

### 6.3 ISS-0004 足以记录现象，但下一步归因方向有偏差

**位置：** `docs/issues/ISS-0004-proofread-check-source-mismatch.md:16-44`；实际比较逻辑 `tools/proofread-textbooks.py:195-215`。  
**等级：major（根因跟踪质量）；E2。**

- 两个复现命令与当前失败位置一致；错误发生在 `proofread()` 的 PDF/XLSX 行比较阶段，早于 `sourceHashes` 输出和 `--check` 文件比较，这一判断正确。
- 但 `:43` 建议检查 XLSX 与 `proofread-corrections.json` 的“期望是否漂移”，方向不准确：`:195-215` 的 `expected` 直接读自当前 XLSX，`src` 来自 PDF；此阶段根本没有读取 `proofread-corrections.json`。corrections 是在后续 `build_outputs()` 才应用。应优先检查当前 XLSX 单元格、PDF 提取的 `sourceType/sourceLesson`、页码范围及解析规则，而不是 corrections 期望值。
- “HEAD 原版同样失败”有作者所述对照实验（`:34`，E1-Owner），且本次 diff 未修改 `:195-215` 的比较逻辑，因此“非 T-0024 引入”总体可信。但记录没有保留原版临时路径、完整命令和完整 trace，外部审阅者无法按文档重建对照实验。
- 标题“任何路径下都失败”是从默认 refs 与一个外部备份路径推广；严格说只验证了这两份相同内容来源，不能证明任意目录、任意内容都失败。建议改为“当前 12 册输入在默认及已校验备份路径下均失败”。
- 可先把当前 XLSX/PDF 的 SHA-256 与 `proofread-corrections.json:5-18` 的历史 `sourceHashes` 对比，快速区分“源文件变化”与“解析/代码回归”；随后再定位 row 49 的具体字段差异。

## 七、建议的修复顺序

1. 修复并测试 A5 的逻辑 workbook ID、所有物理读取路径及教材准备调用链；更新 T-0024 验收证据。
2. 清理/拆分 `efdff51` 中不属于 T-0024 的 App README 变更，确保提交快照内链接和命令自洽；后续如重写历史需另行明确授权，本评审不建议自行改写。
3. 补齐 `.gitignore` 的 Pods、`.symlinks`、嵌套 `.cxx` 与嵌套签名材料，并做正反例检查。
4. 修正不可执行的 `npm run cap:*` 命令、教材再生成条件、备份状态措辞和数字时点。
5. 统一 Flutter 方案的阶段 B 条件、D5/D4、D3 与风险 5、M0 状态及周数口径；把导出桥和版本递增纳入里程碑。
6. ISS-0004 先做源哈希比对和 row 49 字段级最小复现，再决定修解析器还是更新源数据/corrections。

## 八、保留意见与验证边界

- A3“现在不停止跟踪生成产物”的判断合理；本评审不主张立即 `git rm --cached`，也不主张为形式整齐搬迁 docs/tools。
- 两套原生工程相邻并不必然导致全局 Gradle/CocoaPods 缓存互串；主要风险仍是脚本、路径和清理操作进入错误工程。此点与原结构评审的保留意见一致。
- 本次只做只读代码、文档和提交快照核验；未创建 Flutter 工程、未运行构建或完整测试，也未独立复跑 `docs:check`、Python 校对脚本及外部备份校验。`node tools/check-doc-links.mjs` 因当前执行 profile 不允许而未运行。因此除直接 `git show` 与文件统计外，作者的运行结果均按 E1-Owner 对待。
- 工作区中 T-0022/T-0023 的未提交实现、package 脚本和 ADR 不属于本次评审结论；它们可能解释当前工作区为何与 `efdff51` 提交快照不同，但不能修复已提交快照的自包含性。
