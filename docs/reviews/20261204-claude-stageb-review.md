# 独立评审：阶段 B 目录归拢方案（160c45a）

最终结论：通过（R5）；下方 R1“不通过”为初审结论，R2–R5 记录逐项复核与闭环过程。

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

## R2 复核

- 对象：`bcef895` 的修复及当前可读源码；下列源码行号按当前工作树。
- 方式：仅静态阅读 `tmp/stageb-fix-diff.txt`、迁移清单、结构评估、Flutter 方案和相关源码；**未运行 Bash、Git、构建或测试，也未复跑扫描**。
- 证据：直接读到的源码/文档记 E2；Owner 的统计与实测保留为 E1-Owner；安装、同步、构建、dev、ignore 和真机结果仍为 E4。

### 结论

**有条件通过。**

R1 的 **B1 blocker 已解除，没有发现新的拓扑 blocker**。workspaces、`capacitor/` 独立 cwd/package、`webDir`、依赖解析、Gradle 由 sync 生成和干净安装顺序已经形成可实施的正确方向；M2、m1–m4 基本闭合。

但清单还不能被视为“完整且逐字可照抄”的路径方案：`src` 跨 root import 的新深度有明确错误，浏览器还引用了 `docs/` JSON，`refs` 的旧表述没有在所有主动文档中清干净，docs 检查与根脚本委托也未完全落到执行步骤。**批量移动前应先修正下面 3 项 Major 文档缺口**；其余安装、原生和运行时事项仍须由实施后的实测关门，不能据本文判定阶段 B 已验证通过。

### 逐项闭合情况

| 项目 | 状态 | 复核结果 |
|---|---|---|
| **B1** | 主体闭合，剩执行细节 | 根私有 workspaces、`web/` 与 `capacitor/` 两个 manifest、`webDir: "../web/dist-app"` 的 cwd 前提、`checkPackage()`、向上解析依赖、`@capacitor/core` 的 Web 构建需求及 Gradle 不手写均已写明（E2）。干净 clone 的根 `npm ci` 也已入验收。尚需明确各依赖归属及 `app:sync`／`app:ios`／`app:android` 的新委托命令，见 R2-Major-3、R2-Minor-2。 |
| **M1** | 部分闭合 | 已把统计限定为 `tools/`＋`test/` 的 `public/`、`resources/` 字面量，补入静态 import、测试、10 个 Python、模板字符串/拼接及 `../src` 纠错。但 6 个 `src` import 的改写规则有误，并漏掉至少一个 `docs/` import 和 app-audio 根路径/原生路径改造，见 R2-Major-1。181/60 的可复现证据及历史脚本、`.venv` 处置仍不完整。 |
| **M2** | 基本闭合，有数量笔误 | 旧→新分类、16 条原生规则、`web/public/characters`、`web/test/data`、正反例、`--no-index`、暂存区复查和原子顺序均已覆盖。实际 `app/...` 为 **22 条**，不是表中的 20 条；修正后 7＋9＋2＋22＝40，正好对应 40 条中间斜杠规则。 |
| **M3** | 部分闭合 | App 最新构建/音频、Python、dev fs allow、docs 数量、双端 sync/strict-sync、双端 clean build 和分别做启动/音频冒烟均已进入矩阵。剩余问题是 docs 扫描根/排除规则和主动文档更新没有形成明确改动项；strict-sync 命令也应与 `cap sync` 分开写清。 |
| **M4** | 部分闭合 | 清单第六节已正确区分“阶段 A 不动物理目录”和“阶段 B 迁至 `data/refs`”，并保留逻辑 ID `refs/<文件名>`、默认参数及外部备份。但结构评估和 Flutter 方案仍有未限定阶段的“不搬 refs”旧句，见 R2-Major-2。 |
| **m1** | 已闭合 | 已改成 52 条含斜杠＝40 条中间斜杠锚定＋12 条通用目录名；最终仍以实施时 `git check-ignore --no-index` 为准。剩余的 app 条数笔误归入 M2/Minor-1。 |
| **m2** | 已闭合 | 已明确 `tools/build.mjs`、`test/base-path.test.js`、`check-textbooks.mjs` 的 `../src` 同向搬迁后不变，真正变化的是指向其他顶层目录的路径。 |
| **m3** | 已闭合 | 已限定 `tools/build.mjs` 的 URL 与 `web/dist*` 布局，并注明 cwd/workspace 要求；执行时统一使用 `npm run build -w web` 即可。 |
| **m4** | 已闭合 | `docs/Flutter重写方案.md:194` 已改为顶层 `capacitor/`，删除“迁移窗口”和 `mobile-legacy/`，并说明无外部数据迁移前提及后续删除决策。 |
| **m5** | 部分闭合 | `data/refs`、`data/tts`、`data/pinyin-record` 及 refs 外部备份的口径已基本一致；根 `.venv` 是否保留、`audio:aliyun` 如何调用仍未交代。 |

### 仍存缺口

#### Blocker

无。现有 workspaces 方向不需要再次推翻；以下 Major 是实施前应修正的清单错误，不是已验证的运行结果。

#### Major

1. **`src` 相对路径不能统一改成 `../../../data/resources`。**（E2）
   - `src/recorder/tasks.js:2`、`src/data/reading-audio.js:1`、`src/data/textbooks.js:1` 当前从 `src/<子目录>` 用 `../../resources/...`；搬到 `web/src/<子目录>` 后应为 **`../../../data/resources/...`**。
   - `src/platform/audio/native-audio.js:2`、`src/engine/recognition/corrections.js:3-4` 当前从更深一级目录用 `../../../resources/...`；搬家后应为 **`../../../../data/resources/...`**。
   - `src/recorder/tasks.js:1` 还静态导入 `../../docs/拼音音节合成列表.json`，搬家后应为 `../../../docs/...`。因此 dev 验收不能只提 6 个 resources 模块，也不能只允许 `web/` 与 `data/resources`；至少还要覆盖这个 `docs/` JSON 请求，并按 Vite 实测配置最小 `server.fs.allow`。
   - `tools/app-audio/check-package.mjs:7-12` 以 `import.meta.dirname, '../..'` 为 root，并保存旧 `ios/...`／`android/...` 路径；`prepare.mjs` 也有同类 root/原生路径。搬到 `web/tools/app-audio` 后，`../..` 会指向 `web/`。清单应明确拆分 `WEB`／`ROOT`／`DATA`／`CAPACITOR` 并先改脚本，而不只是在验收第 14 项检查“是否误建旧目录”。

2. **refs 旧结论仍未在所有主动文档中消除。**（E2）
   - `docs/Flutter重写方案.md:233` 仍无条件写“`refs/`：不搬目录”。
   - `docs/仓库结构评估.md:171` 仍把 A5 概括为“不动 `refs/` 物理目录”；同文件 `:93` 虽位于阶段 A 表内，也建议显式加“阶段 A”限定并链接第六节。
   - 这些句子应统一为“阶段 A 不动；阶段 B 按迁移清单移至 `data/refs`；逻辑 source ID 始终为 `refs/<文件名>`”，否则实施者会在同一组文档中得到相反指令。

3. **docs 检查和根命令委托还没有形成可执行改动项。**
   - 当前 `tools/check-doc-links.mjs:4-5` 直接以 `process.cwd()` 为根，且只排除 `.git`、`node_modules`、`dist`。搬进 `web/` 或通过 workspace 执行时可能只扫 `web/`；在仓库根扫描时又需按新树确认 `dist-app`、`app/build`、`app/.dart_tool`、Pods/Gradle 等生成目录的排除和预期 Markdown 集合。验收不能只写“核对数量”，应先固定脚本 root、排除集和计数口径。
   - README、`AGENTS.md`、`docs/仓库结构说明.md`、相关任务卡中的目录归属及构建/测试/app 命令必须列入同次主动文档更新；历史 handoff/review 可不重写。
   - 根 `app:sync` 不能继续在仓库根执行旧的 `cap sync`。需明确类似“先构建 Web workspace，再从 `capacitor/` workspace/cwd sync”的唯一入口；`app:ios`、`app:android` 同样应委托到 `capacitor/`。具体实现可由 Owner 选择 npm workspace 命令或显式 `cd`，但应写进清单。

#### Minor

1. **ignore 数量笔误：** 清单第四节和目标说明中的“`app/...`（20 条）”应为 **22 条**；不要为凑 40 而漏改两条 Flutter 规则。
2. **“workspaces 下只有一处版本声明”不严谨：** 单一 lockfile 不等于两个 manifest 自动只有一份 semver。应明确 `@capacitor/core` 在 Web 与 Capacitor workspace 的声明及一致版本，CLI/Android/iOS 归入 Capacitor 侧，并由 `npm install` 更新唯一 lockfile。
3. **验收命令有歧义：** 第 6 项应写出 `npm run app:audio:check -w web`（及所需 feature 变体）；第 7 项应明确先 `cd capacitor && npx cap sync`，再从正确 cwd 运行音频检查器的 `--strict-sync`。`--strict-sync` 是 `tools/app-audio/check-package.mjs` 的选项，不是 `cap sync` 参数。第 3 项可直接统一为“在仓库根执行 `npm run build -w web`”，避免“必须在 `web/` cwd”与 `-w` 表述混用。
4. **181/60 尚不可独立复核：** 本评审接受其为 E1-Owner 测量结果，但未看到扫描命令、原始输出及“同一文件去重/跨两类计数”的口径。建议保存可复现命令或逐文件机器清单；同时明确一次性 Python/更新脚本是迁移、改路径还是归档不验收，不能让“10 个全部”之后仍无处置状态。
5. **`.venv` 与数据目录口径：** 若 `.venv` 留在仓库根，`audio:aliyun` 不能继续使用相对脚本 cwd 的 `.venv/bin/python`；若移入 `web/`，通用 `.venv/` ignore 虽可匹配，但需同步命令和文档。请在清单中选定一种，并说明 `tts/`、`pinyin-record/` 的实际仓库内位置及外部备份边界。

## R3 复核

- 对象：`6296fdf` 与 v0.2《阶段B迁移清单》；同时核对结构评估、Flutter 方案和相关当前源码。
- 方式：仅静态阅读；**未运行 Bash、Git、grep、构建或测试，未复现 181 处计数**。以下直接源码结论为 E2，实际命令结果仍为 E4。

### 结论

**有条件通过。**

三项 R2 Major 的实质内容均已落入清单，其中 R2-Major-1 可判定完全闭合；没有发现新的拓扑 blocker 或新的 Major 设计缺陷。剩余问题是一处错误章节指引、计数命令与口径不等价、两条验收命令的 cwd 仍不严谨、docs 排除规则需要可实现地表述，以及 `.venv`／数据目录仍保留备选措辞。这些不需要重新讨论拓扑，但应在按清单执行前修正，避免实施者照抄命令时得到假失败或误以为位置尚未拍板。

因此本轮尚不写“全部闭合”。完成下列 5 项 Minor 文字/命令修正后，即可进入阶段 B 实施；安装、sync、dev、ignore、构建和真机等 E4 项仍须按清单第六节及实测结果关闭。

### 逐项闭合情况

| R2 项 | 状态 | 复核结果 |
|---|---|---|
| **Major-1：`src` 7 处 import** | **闭合** | 清单第 2.1 节逐文件深度正确：`recorder/tasks.js:2`、`data/reading-audio.js:1`、`data/textbooks.js:1` 为 `../../../data/resources/...`；`platform/audio/native-audio.js:2` 与 `engine/recognition/corrections.js:3-4` 为 `../../../../data/resources/...`；`tasks.js:1` 的 docs JSON 为 `../../../docs/...`。dev 最小 allow 也已包含 `web/`、`data/resources`、`docs/`，并覆盖该 JSON。 |
| **Major-1：app-audio** | **闭合** | 第 2.2、三节明确要求把 `check-package.mjs`／`prepare.mjs` 的 root 拆成 `ROOT`、`CAPACITOR`，并修改旧 iOS/Android 与写入路径；`paths.mjs` 已增加 `CAPACITOR`，不再只依赖验收时发现误建目录。 |
| **Major-2：refs 表述** | **基本闭合，剩一处指引** | `docs/Flutter重写方案.md:233`、`docs/仓库结构评估.md:171` 均已限定阶段 A 并指向第七节；清单第七节完整保留阶段 B 目标、逻辑 ID 和备份口径。但 `docs/仓库结构评估.md:93` 仍写“见迁移清单**第六节**”，实际 refs 内容在**第七节**。 |
| **Major-3：docs 检查** | **基本闭合，剩实现精度** | 已要求 `--root .`／固定仓库根、扫描数量断言及主动文档同步；但当前 walker 按目录名排除，清单中的 `web/dist`、`app/android/**/build` 等相对路径不能直接加入现有 `Set` 就生效。Capacitor 的 Pods/Gradle/build 目录也应确认纳入排除，详见 Minor-3。 |
| **Major-3：主动文档与命令委托** | **闭合** | 第五节已明确 README、`AGENTS.md`、`docs/仓库结构说明.md`、相关任务卡；根 `app:sync` 先构建 Web workspace，再运行 `capacitor` workspace 的 `sync`，`app:ios`／`app:android` 同样委托到 Capacitor cwd，入口可执行且不再从仓库根裸跑 `cap`。 |
| **Minor：app/ 22 条** | **闭合** | 第四节已改为 `7 + 9 + 2 + 22 = 40`，与当前 `.gitignore` 静态条数一致。 |
| **Minor：core 与 lockfile** | **闭合** | 第一节明确两个 manifest 各声明一次且版本相同，CLI/Android/iOS 归 Capacitor，同一 lockfile 不消除版本声明重复，并提出升级时校验。 |
| **Minor：验收命令与 strict-sync** | **部分闭合** | 第 3–6 项已统一为仓库根 `-w` 形式，第 8 项也明确 `--strict-sync` 属于音频检查器而非 `cap sync`。但第 7 项又使用 `cd capacitor`，第 11 项从仓库根直接运行 `web/tools/build.mjs` 仍有 cwd 问题，见 Minor-2。 |
| **Minor：181 处复现口径** | **部分闭合** | 已补范围和命令，但命令只匹配以 `'public...`／`'resources...` 开头的单引号字符串，与“含模板字符串、拼接及 `../resources`”的文字口径不一致，不能据此保证得到 86/95/60，见 Minor-1。 |
| **Minor：`.venv`／tts／pinyin-record** | **未完全闭合** | 目标树和 ignore 已倾向 `data/tts`、`data/pinyin-record`，但第五节仍写“建议”并保留 `.venv` 备选；应把选定方案写成确定指令，而不是留两个可选状态。 |
| **Minor：一次性脚本处置** | **闭合** | 第 2.4 节已明确常规脚本、三个一次性历史脚本、联网/凭据脚本分别为迁移验收、迁移但不常规验收、迁移改路径但不执行外网计费请求。 |

### 仍存缺口（均为 Minor）

1. **修正 181 处的复现命令或收窄统计定义。**（E2）
   当前命令不会匹配 `` `resources/...` `` 模板字符串，例如 `tools/check-stroke-coverage.mjs:12`；也不会匹配 `import('../resources/...')`，例如 `test/reading.test.js:73`。第三个 `grep -rl "public/\|resources/"` 又是“含斜杠路径的文件并集”，不等于前两个出现次数的去重文件集合。应让扫描规则明确是否包含反引号/双引号、`../` 前缀、动态 import 和注释，并保证文件数 60 与 86＋95 的去重口径一致；或者把 181 明确收窄为“直接以 `public/`／`resources/` 开头的单引号字面量”，另列其余路径。输出仍按要求保存到 `tmp/stageb-paths.txt`。

2. **统一验收矩阵每条命令的起始 cwd。**
   第 7 项可直接改为仓库根 `npm run sync -w capacitor`，与第五节唯一入口一致；若保留 `cd capacitor && npx cap sync`，须注明该独立步骤从仓库根开始，下一行先回到仓库根。第 11 项不能默认在仓库根执行 `node web/tools/build.mjs /bishun/`：`tools/build.mjs:14-26` 未显式设置 Vite `root`／`configFile`，从根启动可能找不到 `web/index.html` 和 `web/vite.config.js`。应明确写成如 `cd web && node tools/build.mjs /bishun/`，或使用能确保 cwd 为 `web/` 的 workspace 命令，并保留 CDP 前置。

3. **把 docs 排除规则写成 walker 可实现的形式。**
   要么按仓库相对目录路径匹配 `web/dist`、`web/dist-app`、`app/build`、`app/.dart_tool`、`app/ios/Pods`、`app/android/**/build`，要么统一按目录名排除 `dist`、`dist-app`、`build`、`.dart_tool`、`Pods`、`.gradle` 等；不能只把带 `/` 的字符串加入当前 `excluded` 名称集合。建议同时覆盖 `capacitor/ios/App/Pods`、`capacitor/ios/DerivedData`、`capacitor/android/.gradle`、`capacitor/android/app/build`，再以固定根下“预期扫描文件数＋链接结果”验收。

4. **修正 refs 章节链接。**
   `docs/仓库结构评估.md:93` 的“第六节”改为“第七节”。这是文档交叉引用错误，不改变 refs 的迁移决策。

5. **将 `.venv` 与数据目录由建议改为决定。**
   可直接确定：`.venv` 留仓库根，`tts/`、`pinyin-record/` 迁至 `data/`；Web workspace 中的 `audio:aliyun` 用相对 `web/` cwd 的 `../.venv/bin/python`（或实施时验证后的等价明确入口），Python 根路径统一由 `paths.py` 推导。若 Owner 实际选择 `.venv` 进 `web/`，则删除另一方案并同步全部命令。外部备份边界也应随最终位置保持一致。

## R4 复核

- 对象：`fdfbd8d`、v0.2 清单及结构评估第三、五节；另核对了仍链接该清单的 `docs/README.md` 与 Flutter 方案。
- 方式：仅静态阅读，**未运行 Bash、Git、grep、测试或构建，也未实际执行计数命令**。表格求和与行数为人工核算；命令的实际输出仍按 E1-Owner 记录。

### 结论

**有条件通过。**

R3 五项在《阶段B迁移清单》自身中均已得到处理，没有新的拓扑 blocker。但“废弃数字只作为演进说明保留”尚未在主动文档范围内成立，且结构评估第三节仍保留 R2 已判定错误的 `src` 统一改写公式。因此本轮不能判定为全部闭合；下列内容仅是少量文档同步修正，不需要重新讨论 workspaces 或目录拓扑。

### 逐项闭合

| R3 项 | 状态 | 复核结果 |
|---|---|---|
| **1. 计数口径** | **清单内闭合；主动文档同步未闭合** | 第 44–58 行已使用同一组 `PP`／`RR` 正则和明确范围，不再混用旧前缀正则；181／208 只出现在“口径演进说明”中。第 62–114 行正好 53 个文件行，人工累加为 public **107**、resources **128**，与 235 处及公布分项一致。未执行 grep，故不把实际扫描结果冒充为本评审实测。但 `docs/README.md:8` 与 `docs/Flutter重写方案.md:234` 仍把 **181** 当作当前路径数量，不是演进说明。 |
| **2. 验收 cwd** | **闭合** | 第六节验收第 7 项已改为仓库根 `npm run sync -w capacitor`，并禁止从根裸跑 `cap sync`；第 11 项已明确 `cd web && node tools/build.mjs /bishun/`，且说明 cwd 必须为 `web/`。 |
| **3. docs 排除规则** | **闭合** | 第 5 节已识别当前 walker 按目录名命中即跳过，给出统一目录名排除和相对路径前缀两种可实现方案；推荐方案包含 `build`、`Pods`、`DerivedData`、`.gradle` 等，因此覆盖 capacitor 侧的 Android build/Gradle 与 iOS Pods/DerivedData，另含 `.symlinks`、`ephemeral`。 |
| **4. refs 交叉引用** | **闭合** | `docs/仓库结构评估.md:93` 已改为第七节；同文件 `:171` 与 Flutter 方案 `:233` 也指向第七节，阶段 A/B 限定和逻辑 ID 表述一致。 |
| **5. `.venv`／数据位置与备份** | **闭合** | 第 5 节标题已写“已定”：`.venv` 留仓库根，从 `web/` 用 `../.venv/bin/python`；`tts/`、`pinyin-record/` 迁入 `data/`，refs 迁入 `data/refs`。refs 备份路径与第七节一致，并新增一致的 pinyin-record 备份路径。 |

### 仍存缺口

1. **Major（活动文档中的 `src` 改写公式仍错误）：** `docs/仓库结构评估.md:72` 仍写“`src/` 6 处 `../../resources/...` … 变成 `../../../data/resources/...`”。这既不符合三处较深 import 的当前深度，也漏掉 `recorder/tasks.js:1` 的 docs JSON。应改为引用清单第 2.1 节，或明确列出：三个浅层 resources import → `../../../data/resources`；native/corrections 三个深层 resources import → `../../../../data/resources`；docs import → `../../../docs`。否则详细清单正确，而结构评估的“结论级事实”仍会误导实施。

2. **Minor（废弃计数未完全退出当前说明）：** `docs/README.md:8` 和 `docs/Flutter重写方案.md:234` 的“181 处路径清单”应改为 **235 处／53 文件**，或直接改成“路径影响清单”而不重复易过期数字。历史评审、handoff 及清单中的演进说明可保留旧数。

3. **Minor（结构评估第五节的 public 成本概括不准确）：** `docs/仓库结构评估.md:127` 仍写“31 个脚本”，并把不搬 `public/characters` 的理由接到“改 235 处路径”。按新表，含 public 匹配的文件为 **36 个**；235 是 public＋resources 的总保守上界，并非移动 `public/characters` 单独涉及的 characters 路径数。建议改为“多个 tools/test 文件读取 `public/`；完整 public/resources 盘点见清单”，避免把总量误当成该目录的迁移成本。

## R5 复核

- 对象：`0bfc839` 及结构评估第三、五节、`docs/README.md:8`、Flutter 方案 `:234`、迁移清单 2.1 节。
- 方式：仅静态阅读；未运行 Bash、Git、grep、测试或构建。

### 结论

**通过。**

R4 的 1 项 Major、2 项 Minor 均已闭合，未发现新的 blocker 或文档矛盾。

| R4 项 | 状态 | 核对结果 |
|---|---|---|
| **Major：`src` 改法按深度分列** | **闭合** | `docs/仓库结构评估.md:72` 已明确：3 个浅层 resources import 改为 `../../../data/resources/...`；native 与 corrections 两个深层文件中的 3 处 import 改为 `../../../../data/resources/...`；`tasks.js:1` 的 docs JSON 改为 `../../../docs/...`。文件、数量和深度均与清单 2.1 一致。 |
| **Minor：README／Flutter 的废弃计数** | **闭合** | `docs/README.md:8` 与 `docs/Flutter重写方案.md:234` 均已从 181 改为 235，不再把废弃数字作为当前清单规模。 |
| **Minor：public 文件数与迁移成本** | **闭合** | `docs/仓库结构评估.md:127` 已改为 **36 个文件**读取 `public/...`，并明确 235 是 public＋resources 的整体上界，不是移动 `public/characters` 单独的迁移量。 |

**可进入阶段 B 实施；E4 项须按清单第六节实测关闭。**

本结论仅表示文档方案可作为实施依据，不代表依赖安装、Capacitor sync、Vite dev、ignore、构建、Python 测试或双端真机行为已经通过。实施后仍须保存实际命令与结果；未测项不得写成“阶段 B 验证通过”。
