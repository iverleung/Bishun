# 独立评审：阶段 B 目录归拢方案（160c45a）

- Reviewer：Claude Code（独立会话，非 Owner）
- 日期：2026-12-04
- 对象：`160c45a` 的 `docs/Flutter重写方案.md`、`docs/仓库结构评估.md` 改动
- 方式：仅阅读 `tmp/stageb-diff.txt`、`tmp/stageb-facts.txt`、当前源码和本机安装的 Capacitor/Vite 源码；遵守边界，**未运行 Bash、Git、构建或测试命令**。
- 证据口径：**E1-Owner**＝Owner 落盘的实测，本评审未复跑；**E2**＝本评审直接读到的官方/依赖源码或仓库静态事实；**E3**＝静态推断；**E4**＝尚需运行验证。

## 结论

**不通过（不可按当前文本直接实施）。**

目录方向和 `dist*`、`public/characters` 的基本判断正确，但文档给出的顶层 `web/` 与 `capacitor/` 兄弟布局，在“单一 npm 项目、依赖安装到 `web/node_modules`”的隐含前提下**不能可靠运行 `cap sync`**。这是 blocker，不是改一行 Gradle 路径能解决的问题。

此外，路径盘点和验收矩阵尚不完整：测试、能力包、Python、`docs:check`、App 构建前置以及 `web/public/characters`／`web/test/data` 的忽略规则都需要补入实施清单。修正 blocker 和主要项后，可进入有条件通过/复审；不需要重新讨论“从未上架、无用户数据迁移”这一 Owner 已确定的前提。

## 逐条论断核对

### 1. `webDir: "dist-app"` 与 `../web/dist-app` — 基本正确，但有解析前提

**判断：E2 成立；`../web/dist-app` 只在 Capacitor app root/cwd 为 `capacitor/` 时正确，且不是充分条件。**

本机 `@capacitor/cli@8.6.2` 的实现是：

- `loadConfig()` 一开始令 `appRootDir = process.cwd()`（`node_modules/@capacitor/cli/dist/config.js:22-26`）。
- `webDirAbs = path.resolve(appRootDir, webDir)`（同文件 `:48-56`）。
- 因此 `webDir` 不是相对任意 `--config` 文件所在目录，而是相对启动 CLI 时的 app root；标准布局下该目录同时是 config 与 `package.json` 所在目录。
- 从 `capacitor/` 出发，`../web/dist-app` 的路径算术正确。复制流程直接读取 `config.app.webDirAbs`，未发现禁止 webDir 位于 app root 外的限制（`dist/tasks/copy.js:73,95,136-139`）。

所以第 133 行应改成“**在 `capacitor/` 作为 cwd/app root 时**，`webDir` 解析为 `../web/dist-app`”，不能写成无条件成立。

### 2. 关键：`package.json` 在 `web/`，config 和原生工程在兄弟 `capacitor/` — 当前设计不可行

**判断：E2，blocker。**

问题有三层：

1. **Capacitor 只从 cwd 找 config，没有文档所称的 `--config` 退路。**  
   `loadExtConfig(appRootDir)` 只依次查找 cwd 下的 `capacitor.config.ts/.js/.json`（`dist/config.js:120-136`）。CLI 在解析命令前就加载 config（`dist/index.js:19-23`），命令表中也没有全局 `--config` 选项（同文件 `:39-253`）。因此“显式 `--config`/工作目录策略”中的 `--config` 在当前版本不存在；只能显式设置 cwd，或换用受支持的其他入口。

2. **cwd 为 `capacitor/` 时，还必须有本地 `package.json`。**  
   `cap sync` 的前置 `checkPackage()` 直接检查相对路径 `package.json`；不存在时会报“需要在 npm package 或有效 NX monorepo 根运行”（`dist/common.js:44-56`，调用点见 `dist/tasks/sync.js:27-29`）。所以仅把 config、`ios/`、`android/` 搬进空的 `capacitor/` 不够。

3. **`@capacitor/android`、`@capacitor/ios` 和插件从 app root 向上解析，不会找到兄弟 `web/node_modules`。**  
   `resolveNode(root, ...)` 使用 `require.resolve(..., { paths: [root] })`，失败后再尝试 `root/node_modules`（`dist/util/node.js:76-86`）。从 `capacitor/` 向上只会检查 `capacitor/node_modules`、仓库根 `node_modules` 等，不会检查 `web/node_modules`。Android 更新在找不到 `@capacitor/android` 时直接 fatal（`dist/android/update.js:93-99`）；平台检查同样使用该解析器。

   即使把 `android/capacitor.settings.gradle` 手工写成 `../../web/node_modules/...`，也不能修复 CLI 前的包解析和插件发现。相反，若使用 `capacitor/node_modules`，从 `capacitor/android` 到它的路径仍是 `../node_modules/...`；若 npm workspace 把依赖提升到仓库根，则重新生成的路径应是 `../../node_modules/...`。**具体 Gradle 相对路径由实际安装布局决定，不能预先写死为 `../../web/node_modules`。**

还有一个依赖拆分漏项：`src/platform/audio/native-audio.js:1` 直接 `import { registerPlugin } from '@capacitor/core'`，所以 **`@capacitor/core` 必须仍可被 Web/Vite 构建解析**，不能把所有 Capacitor 包都只移到原生侧。

#### 可行替代及代价

| 方案 | 布局与命令 | 代价 |
|---|---|---|
| **推荐 A：顶层 `capacitor/` 作为独立 npm 包** | `capacitor/package.json` + 自己的 lockfile，声明 CLI、Android、iOS、core；`web/package.json` 保留 Web 依赖及 `@capacitor/core`。先在 `web/` 构建，再从 `capacitor/` 运行 `cap sync/open`。 | 两次 `npm ci`、两份 lockfile；两侧 core 版本必须一致。最符合用户指定的顶层目录边界，也最不依赖 npm 提升行为。 |
| **推荐 B：根 npm workspaces** | 根保留一个私有 `package.json`（仅 `workspaces: ["web","capacitor"]` 和委托脚本）及单一 lockfile；`web`、`capacitor` 各有 package manifest。根执行 `npm ci`，用 workspace 脚本构建和 sync。 | 根仍保留 package 入口，目标树需如实调整；需验证 npm 的提升/嵌套安装结果。Capacitor 从 `capacitor/` 可解析自身或根依赖，Gradle 路径以 `cap sync` 生成为准。 |
| **可行但偏离顶层命名：Capacitor app root 放到 `web/` 内** | 例如 `web/capacitor/` 作为 cwd，并放一个最小 `package.json` 满足 `checkPackage`；Node 可向上找到 `web/node_modules`。此时 `webDir` 应为 `../dist-app`，不是 `../web/dist-app`。若直接把 config 与 `ios/android` 放在 `web/`，则可复用 `web/package.json`，但就没有独立的顶层 `capacitor/`。 | 原生壳归入 Web 子树，与用户要求的顶层 `capacitor/` 不完全一致；目录归属、忽略前缀和文档都要相应改变。 |

不建议依赖 `NODE_PATH`、手工 symlink `capacitor/node_modules -> ../web/node_modules` 或在 `capacitor/` 中裸跑 `npx cap`：前两者是未写入方案的环境技巧，后者还可能从网络临时获取未锁定版本。

### 3. `tools/build.mjs` 与 `dist*` 位置 — 判断正确，但要写清 cwd

**判断：E2。**

`tools/build.mjs:10,21-23,29-32` 均以 `import.meta.url` 为锚。`tools/` 与 `src/`、入口 HTML、`dist*` 同时移入 `web/` 后：

- `../dist`、`../dist-app` 指向 `web/dist`、`web/dist-app`；
- `../index.html`、`../print`、`../preview` 仍指向 `web/` 下对应入口；
- 这些 URL 路径本身无需改写。

**建议保留 `web/dist` 与 `web/dist-app`**，这是改动最小的方案。若改到仓库根 `build/`，则上述所有 URL、Capacitor `webDir`、忽略规则和验收路径都要另改，收益不足。

注意：`new URL` 只保证脚本内部路径不依赖 cwd，**Vite 的 root/config 仍受启动 cwd 影响**。`npm --prefix web run build` 或先 `cd web` 后，自动发现 `web/vite.config.js`，其 `__dirname` 也是 `web/`（`vite.config.js:8-9,29,40-44`）。若从仓库根直接 `node web/tools/build.mjs`，不能假定仍会加载 `web/vite.config.js`。因此验收命令必须标明“在 `web/` 内”，或在构建脚本中显式传入 `root`/`configFile`。

### 4. “9 个脚本 16 处”“6 处 src import”与 Vite `fs.allow`

#### 清单一致性

**判断：6 处 `src` JSON import 与事实文件一致（E1-Owner 清单＋E2 抽查）；“9 个脚本 16 处”不自洽，且不能视为完整裸路径清单。**

`tmp/stageb-facts.txt` 的标题写“9 文件 16 处”，但下面只列出 **6 个文件名**、16 个以字面量 `resources/...` 或 `public/...` 开头的 `readFile` 条目。因此“9 个”没有对应清单证据，应修正统计口径或补齐另外 3 个文件。

16 也不是全部 cwd 依赖。仅以已读源码为例，同一批脚本还有：

- `check-reading-audio.mjs:34` 的 `fs.readFile('public' + item.url)`；
- `check-stroke-coverage.mjs:12` 的模板字符串 `resources/textbooks/...`；
- `check-textbooks.mjs:28,33` 的 `public` 拼接和模板字符串资源路径；
- `check-user-audio.mjs:8,12,15,22` 的 `docs/`、`public/audio/...`；
- `prepare-stroke-corrections.mjs:16,29,31-32` 的字形读取及 corrections 写入；
- `tools/character-capabilities/lib.mjs:8-10,17-19` 的 `resources/`、`docs/` 和 root 派生路径。

测试也不是只改 `test/base-path.test.js` 的 `../src`：

- `test/base-path.test.js:9` 另从 `../resources/...` 导入 JSON；
- `test/textbooks.test.js:4-5,87,102,120,130`；
- `test/native-audio.test.js:8-9`；
- `test/reading.test.js:73,90,128,143,166-168,192-195,231-233,257`；
- `test/character-fixtures.test.js:13-14`。

这些文件搬到 `web/test` 后，指向 `data/resources` 的相对路径通常要变为 `../../data/resources/...`；Node 测试中的 cwd 字符串和临时 fixture 布局也要一起处理。

**另一处小事实错误：** `tools/build.mjs`、`test/base-path.test.js`、`tools/check-textbooks.mjs` 的 `../src/...` 不会仅因三者分别从根 `tools/`、`test/`、`src/` 搬进 `web/` 而改变；相对层级保持不变。真正改变的是指向仓库根 `resources/`、`docs/`、`pinyin-record/` 等的路径。

Python 范围同样需要重新盘点：静态可见至少 10 个 Python 文件以 `Path(__file__).resolve().parent.parent` 或 `parents[1]` 取仓库根。不能只写“7 个工具的 refs 问题”；例如 `generate-ark-reading-audio.py`、`generate-aliyun-reading-audio.py` 还分别读取 `docs/拼音音节合成列表.json`、`.env`、`tts/`，搬家后 root 会变成 `web/`。是否保留一次性历史脚本可以另定，但必须在清单中标明“迁移/改路径/归档不验收”，不能漏计。

#### `vite dev` 跨 root import

**判断：需要允许或重新组织数据位置，E3；实际 dev 结果列为 E4 必测。**

Vite 默认 `server.fs.allow` 为 `searchForWorkspaceRoot(root)`（`dist/node/chunks/dep-D4NMHUTW.js:38855-38861`）。`searchForPackageRoot()` 会因 `web/package.json` 停在 `web/`；若无 workspace 根配置，默认允许区通常就是 `web/`。`data/resources` 成为 `web/` 的兄弟目录后，开发服务器读取这些 `/@fs/` JSON 时可能被 fs strict 中间件拒绝。生产 Rollup 构建可以打包 root 外 JSON，不等于 dev 可访问。

可在 `vite.config.js` 显式给 `server.fs.allow` 加入最小必要目录（至少 `web/` 与 `data/resources`），或调整数据导入方式；不建议为图方便无必要地开放整个仓库。最终必须用真实 `npm run dev` 页面及教材/原生音频模块导入做冒烟验收，而不是只跑生产构建。

### 5. `.gitignore` — 密钥风险成立，但“52 条锚定”不准确，验证矩阵不够

**判断：旧 `ios/`、`android/` 锚定规则失效为 E2，三个密钥探针无命中为 E1-Owner；“52 条全部锚定”为错误表述。**

按当前 `.gitignore` 静态分类，事实文件列出的 52 条“含斜杠”规则中：

- **40 条含中间斜杠**，按 Git ignore 规则相对 `.gitignore` 所在目录锚定；旧 `ios/...`、`android/...` 属于此类，移到 `capacitor/` 后确实不会命中新路径。
- **12 条只有末尾斜杠**，如 `node_modules/`、`dist/`、`dist-app/`、`dist-ssr/`、`tmp/`、`.vscode/`、`.idea/`、`pinyin-record/`、`tts/`，仍可匹配任意层级的同名目录，不能称为 52 条都会失效。

除了 Capacitor 密钥，阶段 B 还必须显式处理：

- `public/characters/` → `web/public/characters/`。否则 9,574 个生成 JSON 的忽略语义会丢失。
- `test/data/` → `web/test/data/`。已跟踪的 48 个 fixture 仍受版本控制，但新文件/未跟踪文件可能不再被忽略。
- 16 条旧 `ios/...`、`android/...` 规则 → `capacitor/...`，包括 public、生成 config、Pods、Gradle、本地 SDK 配置、Swift/Java/C++ 密钥与密文目录。
- `app/...` 规则保持不变；通用 `dist*`、`node_modules`、`pinyin-record`、`tts` 规则无需机械加前缀。

“同提交、逐条复测”方向必要，但还不充分，至少缺：

1. 一张“旧规则 → 新规则/保持通用/删除”的完整映射，而不是只列三个密钥正例。
2. 新路径下的正例：`web/public/characters/2.0.1/任意.json`、`web/test/data/new-fixture.json`、全部密钥/密文路径、Capacitor 生成 public/config、`capacitor/android/local.properties`。
3. 反例（不得误忽略）：`web/package.json`、`web/package-lock.json`、`web/public/audio/**`、`web/public/textbooks/**`、`web/src/**`、`capacitor/ios/App/App.xcodeproj/project.pbxproj`、Gradle wrapper、原生源码、`app/pubspec.lock` 和 Flutter 跟踪文件。
4. 对已跟踪文件验证规则时使用 `git check-ignore --no-index` 一类口径，并另外检查最终暂存区，避免“已跟踪所以 check-ignore 不显示”造成误判。
5. 实际运行音频准备与 sync 后，确认生成物落在 `capacitor/`，且 `git status` 不出现密钥材料或意外的 `web/ios`、`web/android`。

顺序上，应在**同一原子变更**中完成 rename 与 ignore 更新；若工作区先删除旧规则再移动文件，会留下旧路径暂时无保护的窗口。可先用新路径探针验证，但旧规则应保留到移动完成，不能在较早提交中单独撤掉。

### 6. `public/characters` 留在 `web/public` — 正确

**判断：E2。**

当前 `vite.config.js` 未覆盖 `publicDir`；Vite 默认将 root 下的 `public` 解析为静态目录（`dist/node/chunks/dep-D4NMHUTW.js:48939-48945`）。搬到 `web/` 后，保留 `web/public/characters/2.0.1` 可继续自动复制到 `dist`／`dist-app`，并维持 `/characters/2.0.1/...` 运行时 URL。

Flutter 打包脚本通过 `--glyphs-dir` 读取该目录也可行，但要明确：

- 该目录被忽略，干净克隆中必须先执行 `resources:prepare`（或让 M1 pack 脚本依赖/调用该步骤），不能假定它始终存在。
- `--glyphs-dir` 的相对基准要固定（建议相对仓库根或明确相对 cwd），不要让 `web/tools`、`web/tools/app-pack` 的不同脚本层级产生两种解释。
- M1 文档中的 `tools/app-pack/build-pack.mjs` 路径应同步为实际的 `web/tools/app-pack/build-pack.mjs`。

### 7. 验收清单 — 有重要漏项；“真机一次”不是充分证据

**判断：E2/E3。**

现有清单保留了子路径构建、CDP base path、音频检查和原生构建，这是好的；但至少还应补：

1. **干净环境的完整安装顺序。** 若采用两个 npm 包或 workspaces，必须在干净 clone/worktree 按实际拓扑执行所有 `npm ci`，不能只在旧工作区挪动现有 `node_modules`。先构建以生成被忽略的字形，再跑依赖这些字形的测试。
2. **`npm run app:build`（以及当前纳入基线的可选功能变体）。** 单独 `cap sync` 不会生成最新 `dist-app`、加密音频和密钥；只 sync 可能复制旧产物。之后再跑 `app:audio:check`、`cap sync` 和 `--strict-sync` 检查。
3. **Python 单元测试与受影响脚本的路径测试。** 上一版有的 Python 测试在新清单中消失；至少恢复 `python3 -m unittest discover` 的实际测试入口，并覆盖 `--refs-dir`、resources/public/docs/tts 新根路径。ISS-0004 的既有失败应单独记录，不能用来掩盖新的路径错误。
4. **`vite dev` 冒烟。** 实际打开首页、加载教材 JSON，并确认六个跨 root 模块在 dev 下均无 fs deny；生产构建不能替代这一项。
5. **`docs:check` 的有效性断言。** 当前 `tools/check-doc-links.mjs:4` 以 `process.cwd()` 为根。搬进 `web/` 后若仍在 `web/` 执行，会只扫描 `web/`，可能漏扫仓库 `docs/` 和根 README 并假绿。应显式传仓库根，或调整脚本 root；同时保留对 `node_modules`、`web/dist*`、`app/build`、`.dart_tool`、原生构建目录等的排除。验收应核对扫描 Markdown 数量与预期，而不只是退出码 0。
6. **主动文档与 Agent 规则同步。** `README.md`、`AGENTS.md`、`docs/仓库结构说明.md`、构建/测试命令及目录归属必须改为新拓扑；历史 handoff/review 中的旧路径不必全面重写。
7. **旧壳 sync 与两侧原生构建仍需执行。** 只要 `capacitor/` 仍保留且音频核心还要复用，移动后就必须验证 config、包解析、Gradle/SPM、public 复制和原生路径。两侧 clean build 能覆盖编译与工程相对路径，但不能证明运行时资源和加密音频正确。
8. **“装回真机一次”远不足以作为唯一证据。** 一次安装最多覆盖一个平台、一个构建变体和一台设备，不能替代另一侧构建、`cap sync`、strict-sync、资源哈希核对及忽略规则验证。对目录搬迁，两侧 clean build 是最低要求；对原生音频/启动等运行时行为，应分别在 iOS、Android 做基本启动与音频冒烟，或明确记录哪一侧尚未验证，不能用“一次真机”宣称双端通过。

## 必须修正项

### Blocker

- **B1：重写 Capacitor 拓扑和命令。** 在“独立 `capacitor` npm 包”“根 workspaces”“把 cap root 嵌入 `web/`”中选定一种，并同步修改目标树、`webDir`、依赖归属（尤其 `@capacitor/core`）、`app:sync/app:ios/app:android`、Android 路径生成原则和干净克隆安装步骤。删除不存在的 cap `--config` 方案。

### Major

- **M1：重做完整路径影响清单。** 不要沿用“9 文件 16 处”作为完整口径；纳入全部 fs 读写、模板字符串路径、测试 fixture、能力包、Python、docs、pinyin-record/tts、`.venv` 命令和原生音频脚本。明确哪些历史脚本迁移、哪些归档不验收。
- **M2：把 ignore 映射和正反例写成可执行验收表。** 特别补 `web/public/characters`、`web/test/data`，并保证 rename 与规则更新原子完成。
- **M3：补验收假绿防护。** 加入 App build/最新产物核对、Python 测试、dev fs allow 冒烟、docs 实际扫描根/数量、双端 sync 后 strict 检查及原生运行时冒烟。
- **M4：解决 refs 目标矛盾。** `docs/仓库结构评估.md:93` 与 `docs/Flutter重写方案.md:233` 仍写“A5 refs 不搬目录”，目标树却写 `data/refs/`。应明确“A5 的不搬仅适用于阶段 A；阶段 B 是否物理移动”，并统一默认 `--refs-dir`、外部备份和逻辑 source ID 不变的表述。

### Minor

- **m1：** 将“52 条锚定规则”改为“52 条含斜杠规则，其中 40 条中间斜杠锚定、12 条目录名规则仍可跨层级匹配”；最终以 Git 实测为准。
- **m2：** 改正“`../src` 随 tools/test/src 搬家而需变化”的说法；保持同级相对位置时它不变，变化的是指向仓库其他顶层目录的引用。
- **m3：** `tools/build.mjs` 的“无需改路径”应限定为脚本 URL 与 `web/dist*` 布局，并注明 npm/cwd。
- **m4：** `docs/Flutter重写方案.md:194` 风险 7 仍提“旧壳度过迁移与回滚窗口”和 `mobile-legacy/`，与新 D3、顶层 `capacitor/` 命名不一致，应改为无外部数据迁移前提下的旧壳保留/归档条件。
- **m5：** 目标树中的 `data/refs`、`data/pinyin-record`、`data/tts` 与 `.venv`、外部备份说明应一致；不要让脚本和读者无法判断哪些物理目录在仓库内、哪些仅在外置备份。

## 建议的实施顺序

1. 先确定 B1 的 npm/Capacitor 拓扑，并在任务卡中写出唯一命令入口。
2. 生成完整路径与 ignore 映射；先做新路径探针和干净环境安装设计。
3. 在同一变更中移动目录、更新 ignore、修改路径与主动文档；保留旧规则到移动完成，避免中间裸奔。
4. 按“干净安装 → 生成字形 → Web 构建/测试 → dev 与子路径冒烟 → Python/docs → App build/audio → cap sync/strict-sync → 双端 clean build/运行时冒烟”的顺序验收。
5. 保存每条命令的实际退出结果、扫描数量、产物 hash/文件清单和未覆盖设备；若 ISS-0004 等既有问题阻断，单独标注基线失败，不得记为搬家验证通过。

## 未验证事项

本评审没有执行 `cap sync`、Gradle/Xcode 构建、`git check-ignore` 或任何测试，因此上述运行时结论中，凡标注 E3/E4 的部分必须由实施后的实测关闭。特别是：实际 npm 提升布局、Vite dev 是否拒绝具体 `/@fs/data` 请求、移动后 Xcode/Android 工程是否还有未发现的绝对路径，以及真机音频行为。
