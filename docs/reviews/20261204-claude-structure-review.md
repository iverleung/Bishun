# Claude Code 独立评审：仓库目录结构评估

- 评审者：Claude Code（claude CLI 2.1.316，独立只读会话）
- 评审时间：2026-12-04
- 评审对象：`docs/仓库结构评估.md`（v0.1）
- 说明：以下为评审输出原文转录，未改动事实与结论，仅去掉 CLI 元信息。

---

## 总体判断

**“现阶段只隔离、不做整体搬家”的方向成立，但文档不能按现稿直接执行。**

- 立即做 **A0 忽略规则**和 **A2 原生工程归属**是合理的；其余项目并非同等低风险。
- **A3、A5 不属于“隔离”**：A3 会破坏干净克隆的构建前置条件，A5 涉及教材来源哈希、校验脚本和文档链接，应拆成独立任务。
- 阶段 B 的目标树遗漏了 `src/` 对 `resources/` 的直接导入、原生工具链硬编码、`.gitignore` 路径锚定和 Capacitor 配置工作目录，按树直接 `git mv` 会产生断链、构建失败，甚至让旧壳生成的密钥文件失去忽略保护。
- 数字盘点存在实质性错误，尤其是 **docs 的 99 个文件**和**字形/音频数量口径**。

以下路径均相对仓库根；数量为本次只读实测（E1），代码结论来自当前源码（E2）。审查快照为 HEAD `f9fff79`，工作区已有其他未提交修改。

## 数字核对

| 项目 | 文档值 | 实测值与反例 |
|---|---:|---|
| `docs/` 跟踪文件 | **99** | `git -c core.quotepath=false ls-files docs \| wc -l` 为 **161**。其中根目录 **42**、子目录 **119**。99 恰好等于 `git ls-files docs \| grep -c '^docs/'`，另有 **62** 个中文路径被 Git C-quote 后以 `"docs/` 开头，容易被漏算。 |
| `docs/` 实际文件 | “99 个文件平铺” | 磁盘共 **172** 个文件，其中 Markdown **139** 个；Git 跟踪 Markdown **129** 个。`docs/` 根目录只有 **45** 个普通文件（38 个 Markdown），另有 **11** 个子目录，包括 `tasks/`、`handoffs/`、`reviews/`、`issues/`、`adr/`、`product/`、`archive/` 等。因此“99”和“平铺”都不成立。 |
| `public/characters/` | **9,576 个字形 JSON** | 全部 JSON 确为 **9,576**，但其中包括 `manifest.json`、`checksums.json`；排除这两个文件后是 **9,574 个字形 JSON**，与 `README.md:49` 的 9,574 字一致。应写成“9,574 个字形文件 + 2 个清单 JSON”。 |
| `public/audio/` | **1,476 段拼音 + 31 段笔画** | 这只是当前 v2 集合。实际为：读音 v1 **173** 个 MP3、读音 v2 **1,476** 个；笔画 v1 **31** 个、笔画 v2 **31** 个，合计 **1,711 个 MP3**。另有 4 个 manifest JSON、3 个 `SOURCE.html`，实际 1,720 个文件；Git 跟踪 **1,718** 个，两个 `.DS_Store` 未跟踪。 |
| 三个生成目录的提交体积 | **约 17 MB** | HEAD 中 `public/audio`、`textbooks`、`character-capabilities` 共 **2,044 个 blob、15,050,494 字节**，即 **14.35 MiB / 15.05 MB（十进制）**。当前工作区实际文件字节约 15.06 MB；`du` 因大量小文件占块为 **19,044 KiB，约 18.6 MiB**。“17 MB”没有说明统计口径。 |
| `docs/` 体积 | **4.2 MB** | `du -sk docs` 为 **4,360 KiB = 4.26 MiB**，`du -sh docs` 显示 **4.3M**。属于小幅舍入误差，不影响结论。 |
| `public/` 跟踪数 | **2,095** | 正确。 |
| 其他主要体积和跟踪数 | — | `tmp 2.2G`、`android 460M/56`、`refs 207M/1`、`node_modules 123M`、`pinyin-record 70M`、`dist 69M`、`public 67M`、`ios 58M/25`、`dist-app 54M`、PDF `49M`、`backup_static 15M/7`、`resources 3.2M/23`、`src 440K/47` 均与实测基本一致。`refs/` 实际是 **13 个 PDF + 1 个 XLSX**。 |

另外，“40+ 份日期化记录”大致成立：当前递归有 **42** 个日期开头的文件，其中 handoffs 25、reviews 17。

## 阻断级问题

### 1. A3 会让干净克隆在 `prebuild` 阶段失败，也不会让 Git 仓库立刻变瘦

`package.json:34` 的 `prebuild` 只运行资源准备和检查，不重新生成音频、教材和能力包；而这些检查直接读取现有文件：

- `tools/check-audio.mjs:5-6,15-16` 读取 `public/audio/strokes/...`。
- `tools/check-reading-audio.mjs:15-16,34-40` 读取 v1 manifest、音频和来源文件。
- `tools/check-textbooks.mjs:28-34` 读取并哈希全部公开教材 JSON，同时读取 `resources/textbooks/pilot-v1/`。
- `tools/character-capabilities/check-overlays.mjs:9-11` 依赖 `public/character-capabilities/v1` 和字形树。

因此，在当前工作区执行 `git rm --cached` 后，本地文件仍在，**现有工作区的成功不能证明干净克隆可构建**。其他人拉取包含删除记录的提交时，未修改的已跟踪文件还可能被 Git 实际删除。

这些文件也不能一概视为“可随意重建的缓存”：`README.md:49,59` 明确称 v2 笔画和读音来自用户录音；`pinyin-record/` 又被 `.gitignore:36` 忽略。教材重建还依赖未入库的 `refs/` PDF。能力包生成脚本则包含多批评审裁定，并非普通压缩产物。

同时，`git rm --cached` 只从索引和新提交的树中删除：

- 本地文件不会立即减少；
- `.git/objects` 仍约 **40 MB**；
- 历史 blob 不会消失，普通克隆仍会下载历史。

所以“仓库立刻变轻约 17 MB”是错误收益描述。若确实要停止跟踪，应先证明每类资源有干净环境下的生成、恢复或外部不可变备份方案，并用新克隆验证。

### 2. 阶段 B 移动目录后，多条忽略规则会失效，包括密钥材料规则

`.gitignore:34,43-60` 中带路径斜杠的规则是锚定当前目录的。对假设的目标路径做 `git check-ignore` 探针，以下均无命中：

- `web/public/characters/2.0.1/manifest.json`
- `mobile-legacy/ios/App/App/NativeAudioKey.swift`
- `mobile-legacy/ios/App/App/SecureAudio/x.bin`
- `mobile-legacy/android/app/src/main/assets/secure-audio/x.bin`
- `mobile-legacy/android/app/src/main/cpp/native_audio_key_material.cpp`
- `mobile-legacy/android/local.properties`

尤其是 `NativeAudioKey.swift`、JNI 密钥源和 `secure-audio/`，移动后可能从“已忽略”变成可被 `git add`。阶段 B 必须**先迁移并验证忽略规则，再移动目录**，同时用正、反例确认源代码和应提交的 lockfile 没有被误伤。

### 3. `web/` 搬迁不是改 Vite 入口那么简单，且现有 base-path 测试不能替代部署验证

具体耦合包括：

- `package.json:11,22` 直接从仓库根运行 `vite` 和 `vite preview`。配置移到 `web/vite.config.js` 后，根目录不会自动发现它。
- `tools/build.mjs:10,20-24,29-32` 写死 `../dist`、`../dist-app`、`../index.html`、`../print`、`../preview` 及清理路径。
- `src/data/textbooks.js:1` 直接导入 `../../resources/textbooks/pilot-v1/index.json`。若 `src` 移到 `web/src`、`resources` 移到 `content/resources`，该导入必须同步修改，否则解析到不存在的位置。
- 多个测试和工具导入 `../src/...`，例如 `test/base-path.test.js:4-8`、`tools/check-textbooks.mjs:3`。

仅传 `--config web/vite.config.js` 仍不够：若不明确 `root: 'web'` 和 `publicDir`，Vite 的根目录、默认 `public/` 以及开发服务器行为都可能改变。也不要把 `/characters/...`、`/audio/...` 这类运行时 URL 当成文件系统路径批量改成 `/web/...`。

关于子路径部署：

- `test/base-path.test.js:16-49` 只是直接构造 store，并测试 `/`、`/bishun/` 两组前缀；它**不解析构建后的 HTML，也不调用 Vite**。
- 真正的构建产物浏览器 smoke 是 `test/browser-base-path.mjs`，其中 `:7` 默认 `/bishun/`、`:8-25` 服务 `dist`；它需要 CDP，且不在 `package.json:29` 的 `npm test` 列表中。
- `.github/workflows/` 不存在，只有 `.github/copilot-instructions.md`，所以没有 CI 会自动发现这些问题。

阶段 B 至少要显式执行 `node tools/build.mjs /bishun/`，更新静态服务器的产物根目录，并运行浏览器子路径检查；`npm test` 全绿不能证明 `/bishun/` 部署正常。

### 4. `mobile-legacy/` 目标树不足以保证旧壳可构建

直接移动旧平台目录会遇到：

- `capacitor.config.json:4` 的 `webDir` 是 `dist-app`。若配置一起移入 `mobile-legacy/`，该值会相对新工作目录解析，必须改成类似 `../build/dist-app`，或明确继续从仓库根使用单独配置。
- `android/capacitor.settings.gradle:3` 使用 `new File('../node_modules/@capacitor/android/capacitor')`。移到 `mobile-legacy/android` 后会错误指向 `mobile-legacy/node_modules`。这是 Capacitor 生成文件，应通过受支持的 sync/update 重新生成，而不是只手改一处。
- `package.json:19-21` 的 `cap sync`、`cap open ios`、`cap open android` 都默认操作根目录旧壳。
- `tools/app-audio/prepare.mjs:15-20,35-40` 不只检查旧路径，还会创建目录并写入 Swift/C++ 密钥材料。移动后若直接运行未修改版本，它会在**根目录重新创建一套 `ios/`、`android/`**，而真正的 `mobile-legacy/` 收不到新密文和密钥。
- `tools/app-audio/check-package.mjs:194-198` 和 `tools/character-capabilities/check-package.mjs:11-12` 同样写死旧原生路径。

因此，阶段 B 的验收不能只有“Xcode/Gradle 能打开”，还必须包括一次完整的 `app:build`、音频准备、`cap sync`、`app:audio:check` 和干净目录原生构建。

### 5. A5 漏了 `check-textbooks.mjs`，改 `sourceHashes` 的影响比文档描述的更大

`tools/proofread-textbooks.py:17,122-129` 写死物理 `refs/`，并生成 `refs/<书名>.pdf` 形式的逻辑来源 ID。

但读取这些 ID 的不止文档：

- `resources/textbooks/proofread-corrections.json:5-18` 保存这些 `refs/...` 键。
- `tools/check-textbooks.mjs:20-23,35,40` 哈希整个 corrections 文件，并明确查找 `sourceHashes[\`refs/${expected.title}.pdf\`]`。

如果只把键改成 `content/refs/...`：

1. corrections 文件 SHA-256 改变；
2. `check-textbooks.mjs:35` 会拒绝全部 12 册内嵌的旧 `correctionsSha256`；
3. 12 册源 JSON、公开 JSON、内容哈希文件名和索引都要重新生成；
4. `check-textbooks.mjs:40` 也必须同步修改，否则即使重新生成仍可能查不到 PDF 哈希。

文档链接同样具体存在：`docs/教材字表校对结果.md:23-34` 有 12 个教材 PDF 链接，`docs/archive/教材字表整合方案.md:15-16` 链接 PDF 和 XLSX。`tools/check-doc-links.mjs:19-29` 按 Markdown 文件目录解析普通相对链接，没有 `refs/` 路径映射。

较小的改法是：**物理 refs 目录可通过 `--refs-dir` 或环境变量指向外部备份，但 `sourceHashes` 中的逻辑 ID 保持 `refs/...` 不变**。这样不必触发上述全量哈希链。

### 6. “搬迁前后产物哈希一致”当前无法作为原始文件验收条件

`vite.config.js:30-31,49` 将 `new Date().toLocaleString(...)` 注入 `__BUILD_INFO__`，`src/main.js:211-212` 又会展示它。即使不搬迁，两次构建的主 bundle 也可能因构建时间不同而哈希不同。

应改为：

- 比较 HTML 入口、文件清单和运行时请求 URL；
- 比较内容未变的资源哈希；
- 对包含构建时间的 bundle 做归一化比较；
- 或先引入可复现的 `SOURCE_DATE_EPOCH`，再要求字面哈希一致。

## 建议调整

### 阶段 A 的推荐顺序

1. **先记录基线并避开在制工作。** 当前已有音频、构建脚本和测试的未提交修改，不应把 A3 的 staged deletion 或 A5 的 XLSX 删除混入同一 diff。按项目规则补任务卡/Owner 和验证范围。
2. **A0 先于 `flutter create app`，顺序正确。** 除文档列出的路径，还应覆盖：
   - `app/.flutter-plugins`、`.flutter-plugins-dependencies`、`.packages`；
   - `app/android/.gradle/`、`.cxx/`、`local.properties` 和各层 `build/`；
   - `app/ios/build/`、`DerivedData/`、`Flutter/ephemeral/`、`Generated.xcconfig`、`flutter_export_environment.sh`；
   - `app/android/key.properties`、keystore/JKS 等签名材料。
   
   不要笼统忽略 `pubspec.lock`；Flutter 应用的 `pubspec.lock` 通常应跟踪，`Podfile.lock` 也应按可复现构建策略决定，而不是默认忽略。
3. **同时处理 `docs:check` 的遍历范围。** `tools/check-doc-links.mjs:4-17` 目前只排除 `.git`、`node_modules`、`dist`。Flutter 的 `.dart_tool`、Pods、Gradle/build 目录和 `tmp/` 可能被递归扫描。应限定到文档目录，或补充明确排除项。
4. **创建 Flutter 工程后立即检查 `git status --ignored`，再执行 A2。** A2 不只是目录表，还应规定：
   - `cap sync`、`cap open ios/android` 只用于旧壳；
   - 两侧分别使用明确的 `-project`/`-workspace`、`-scheme`、`-derivedDataPath` 和 Gradle `-p`/工作目录；
   - `tmp/` 中使用不同前缀，避免 Flutter 清理命令误删旧壳证据。
5. **A1 必须在确认没有活动 Xcode/Gradle 构建后执行。** 审查期间曾检测到 `xcodebuild`；而 `docs/handoffs/20261203-doubao-T-0023.md:24` 仍引用 `tmp/DerivedData-iphone-t0023`，多个任务卡也引用具体 `.xcresult`。应先保留这些被引用的结果包，再删除可再生 DerivedData；不能把所有 xcresult 都视为失败日志。
6. **A5 必须先备份并校验，再移动。** 13 个 PDF 没有 Git 副本；只有 XLSX 在册。移动前应保存文件清单和 SHA-256，并明确 XLSX 是跟随移动、`git mv`，还是有意从版本库删除。
7. **A3、A5 均与 Flutter 启动解耦。** 正常 Web 构建并不需要重新读取 refs 原件；A3 则应等干净克隆恢复方案明确后再做。

### 阶段 B 的目标树应补充约束

- 明确根 `package.json` 仍是统一入口，还是 `web/`、`mobile-legacy/` 各自成为可独立安装的项目。不能只移动目录而保留含糊的“双中心”。
- `build/` 可以统一输出，但 `webDir`、Vite `outDir`、浏览器测试静态根、App 检查脚本必须一起改。现有 `dist/`、`dist-app/` 忽略规则因没有前导 `/`，仍能匹配 `build/dist*`；需要改的是代码路径，不是这两条忽略规则本身。
- `mobile-legacy/` 若要接收 `capacitor.config.json`，应同时定义从该目录运行 Capacitor 的方式及指向 `../build/dist-app` 的 `webDir`。
- 移动前先迁移 `.gitignore`，移动后用 `git check-ignore` 对生成的公开资源、SDK 本地配置和密钥路径逐一复测。
- 验收应增加：干净克隆 `npm ci`、资源检查、`npm test`、Python 测试、`docs:check`、`/bishun/` 构建与浏览器 smoke、`cap sync`、音频打包检查，以及两侧原生 clean build。仅“`test/` 全绿”没有包含 CDP、Python、XCUITest/Gradle 的全部范围。
- 阶段 B 的时机需消除文档内部矛盾：第 92 行说等 App 上线和 Web 归属确定，第 113 行写“App 上线后”，第 142 行又建议等 Web 去留确定。更稳妥的触发条件是 **旧壳度过迁移与回滚窗口，且 Web 是否继续维护已有结论**，而不是单纯“App 上线”。

## 遗漏的结构问题

1. **还有一批体积或数据性质不同的目录未交代。**  
   `.venv` 实测 **144 MB**，`pinyin-record` **70 MB**，`.git/objects` 约 **40 MB**，另有忽略的 `tts/` **224 KB** 和 `.workbuddy/`。其中 `pinyin-record/` 是用户录音原始数据、`tts/` 是合成候选，均没有 Git 副本。即使暂不移动，也应纳入“可再生依赖 / 唯一输入 / 历史证据”的备份分类。

2. **`resources/` 与 `public/textbooks/` 不是简单重复目录。**  
   `resources/textbooks/pilot-v1` 有 **13 个文件**（12 个未哈希源书和 index），`public/textbooks/pilot-v1` 有 **22 个内容哈希 JSON**。当前 index 引用 12 个公开文件，另有 **10 个未被 index 引用的疑似旧哈希版本**。可在确认无历史测试或外部链接依赖后清理，并让生成流程清理过期哈希文件；不要直接把两个目录合并。

3. **`backup_static/` 的性质已明确，但目标树漏掉了它。**  
   它是独立的历史静态站，不是 Vite 入口；除 `README.md:189` 的说明外，未找到构建或工具引用。内部使用相对 CSS/JS 路径并从 unpkg 加载 HanziWriter。建议明确“归档到仓库外 / 保留原位 / 经确认后删除”，**不要移进 `web/public`**，否则其约 15 MB 图标和旧页面会被发布。

4. **docs 的主要问题是根目录仍有混合类型文件，而不是“没有分类”。**  
   `docs/README.md:44-69` 已区分必须保持路径的数据证据、archive、tasks、issues、reviews、ADR 等。阶段 A4 应把资源归属说明接入这个索引，而不是再增加孤立文档。阶段 B 不建议为了“99 平铺”而大规模搬迁历史记录；移动历史文档会破坏链接和证据位置，收益很低。

5. **`test/data/` 存在忽略规则与跟踪状态不一致。**  
   `.gitignore:17` 忽略 `test/data/`，但其中 **48 个字形 fixture 已被跟踪**；新文件会被忽略。另有一个明确的 `test/fixtures/character-capabilities/`。可在未来独立测试整理中统一为 `test/fixtures/`，或给稳定数据加显式反忽略规则；这不是 Flutter 启动前的必要搬迁。

6. **tools 的 Node/Python 混放本身不是故障。**  
   当前有 **31 个跟踪的 `.mjs`**（加上未跟踪的 `catalog.mjs` 为 32 个）、**10 个 `.py`** 和 2 个 Python requirements 文件，命令边界基本清楚。真正值得整理的是按音频、教材、能力包等领域归组，而不是按语言机械拆分。

7. **五个根说明文件并非职责重复。**  
   `CLAUDE.md` 只有 11 字节，内容为 `@AGENTS.md`；`GEMINI.md` 明确指向 `AGENTS.md`；`.github/copilot-instructions.md` 也采用同一归属。`README.md` 负责安装、命令和现状，`STROKE_REFERENCE.md` 是笔画领域参考。阶段 A2 只需更新 `AGENTS.md` 和 README 的结构/命令说明，不应把这些入口合并或改写多份规则。

8. **新 Flutter 与旧壳的签名、版本和数据迁移需要专门决策。**  
   旧标识已经明确：
   - iOS：`com.forceorigin.bishun`，见 `ios/App/App.xcodeproj/project.pbxproj:392,413`；
   - Android applicationId：`com.forceorigin.bishun`，见 `android/app/build.gradle:14`；
   - Android namespace：`net.icomes.bishun`，见 `android/app/build.gradle:4`。

   同 ID 同签名时，新包会覆盖旧包，不能并排安装；不同 ID 才能直接并存，但会影响沙盒数据、App Group、钥匙串、深度链接和迁移路径。开发期可考虑明确的 debug/applicationId 后缀，发布升级再恢复正式 ID。不要混淆 applicationId 与 namespace；若移植 JNI/Java 时改 namespace，包声明、JNI 符号、CMake 和生成路径必须一起改。旧 Android release 当前未配置 `signingConfig`，iOS 使用自动签名，新工程不应自行生成新的发布密钥或更换 Team。

## 我保留的意见

- **“Pods/Gradle 缓存互串”被夸大了。** 两个独立工程的项目级 `build/`、`.gradle/`、Pods 目录通常相互隔离，全局 Gradle/CocoaPods 缓存本来就会共享；当前旧 iOS 工程也没有 Podfile，而是使用 `CapApp-SPM`。主要风险是**人或脚本进入错误目录、清理错误 DerivedData、把生成文件写回旧路径**，不是两套工程放在相邻目录就必然损坏缓存。
- **阶段 B 即使在 App 上线后也未必值得立即做。** `web/` 收拢会牵动运行时资源、Python/Node 工具、测试 fixture、历史文档和部署路径；如果 Web 进入维护模式，保留现有根目录并补清楚所有权，可能比一次性搬迁更经济。
- **不建议为了形式整齐而搬迁 `docs/`、拆分 tools 语言或大规模重命名测试 fixture。** 这些改动会制造大量链接和 review 噪音，却不能直接降低 Flutter 与旧壳并存的主要风险。
- 本次严格只读，未运行会生成 `dist/`、修改原生目录或写缓存的构建和测试；以上构建失败结论来自对当前脚本、导入和忽略规则的静态核验，未通过干净克隆实验复现。
