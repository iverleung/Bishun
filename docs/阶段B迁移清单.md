# 阶段 B 迁移清单（可执行版 v0.1）

> 配套文档：`docs/仓库结构评估.md` 第五节（目标树与时机）、`docs/Flutter重写方案.md` 第 8 节。
> 本清单由 2026-12-04 独立评审（`docs/reviews/20261204-claude-stageb-review.md`）的 blocker/major 逐条改写而来。
> 证据口径：E1 已实测 / E2 官方文档或依赖源码 / E3 推断 / E4 未验证。

## 一、拓扑决策：根 npm workspaces（评审方案 B）

评审否掉了「`web/` 与 `capacitor/` 各自独立、依赖只装在 `web/node_modules`」的兄弟布局，理由是 Capacitor CLI 的实际行为（E2，本机 `@capacitor/cli` 源码）：

- `loadConfig()` 以 `process.cwd()` 为 app root，`webDirAbs = path.resolve(appRootDir, webDir)`；
- config 只从 cwd 下的 `capacitor.config.ts/.js/.json` 查找，**CLI 没有 `--config` 选项**（原文里写的 `--config` 不成立，已删）；
- `checkPackage()` 要求 cwd 下存在 `package.json`；
- 平台包用 `require.resolve(..., { paths: [appRoot] })` 解析，只向上层查找，**不会横向找到兄弟目录的 `node_modules`**。

因此选定：**仓库根保留一个私有 `package.json`（只有 `workspaces` 与委托脚本），`web/`、`capacitor/` 各自一个 workspace 包，依赖提升到根 `node_modules`。**

```
bishun/
├── package.json            # 私有，仅 workspaces: ["web","capacitor"] + 委托脚本
├── package-lock.json       # 单一 lockfile（依赖版本唯一事实源）
├── app/                    # Flutter（M0 建，独立于 npm 世界）
├── web/                    # index.html src/ public/ print/ preview/ legacy/ record/
│                           # test/ tools/ vite.config.js package.json dist/ dist-app/
├── capacitor/              # package.json capacitor.config.json ios/ android/
├── data/                   # resources/ refs/ tts/ pinyin-record/
├── docs/                   # 现有文档 + archive/
├── archive/                # backup_static/ STROKE_REFERENCE.md 旧规范 PDF
└── tmp/
```

为什么不用评审方案 A（两个独立 npm 包）：它需要两份 lockfile、两次 `npm ci`，而 `@capacitor/core` 同时被 Web 构建（`src/platform/audio/native-audio.js:1` 直接 import）和原生侧需要，双份 lockfile 会让版本漂移变成静默故障。workspaces 下只有一处版本声明。

必须实测（E4，实施时关门）：

1. `npm install` 后依赖实际落在根 `node_modules` 还是 `capacitor/node_modules`；
2. 由 `cap sync` 重新生成的 `capacitor/android/capacitor.settings.gradle` 里 `projectDir` 相对路径（`../node_modules/...` 还是 `../../node_modules/...`），**以生成结果为准，不手写**；
3. `capacitor/` 作为 cwd 时 `webDir: "../web/dist-app"` 能正确复制产物。

## 二、路径影响清单（E1，181 处 / 60 个文件）

`tools/` 与 `test/` 里指向 `public/`、`resources/` 的**字面路径共 181 处**（`public` 86 处 / 31 文件，`resources` 95 处 / 43 文件）。原文档“9 个脚本 16 处”只统计了单一 `readFile` 形态，严重低估，已废。

| 文件 | public | resources | 备注 |
|---|---|---|---|
| `test/character-overlays.test.js` | 17 | 14 | 最大单点 |
| `test/stroke-coverage.test.js` | 3 | 7 | |
| `test/names.test.js` | 2 | 3 | |
| `test/app-audio-package.test.js` | 0 | 3 | |
| `test/test_textbook_proofread.py` | 0 | 6 | |
| `test/character-package.test.js` | 1 | 0 | |
| `test/browser-stroke-speech.mjs` | 1 | 0 | |
| `test/browser-system-strokes.mjs` | 0 | 1 | |
| `test/base-path.test.js` | 0 | 1 | 另有 `../resources` 静态 import |
| `test/textbooks.test.js` `native-audio.test.js` `reading.test.js` | — | — | 静态 import，见下 |
| `tools/character-capabilities/generate-trad-*-overlays.mjs`（7 个） | 各 3 | 各 2 | 同构文件，可批量改 |
| `tools/character-capabilities/lib.mjs` | 2 | 2 | 被其余脚本共用，优先改 |
| `tools/character-capabilities/check-overlays.mjs` | 2 | 0 | |
| `tools/character-capabilities/check-package.mjs` | 1 | 0 | 写产物 |
| `tools/character-capabilities/review-trad-batch7-matches.mjs` | 2 | 0 | |
| `tools/check-reading-audio.mjs` | 3 | 2 | 含 `'public' + item.url` |
| `tools/check-stroke-coverage.mjs` | 1 | 2 | 含模板字符串 |
| `tools/check-textbooks.mjs` | 1 | 1 | 含 `'public'` 拼接 |
| `tools/check-reading-coverage.mjs` | 0 | 3 | |
| `tools/check-user-audio.mjs` | 0 | 3 | 另有 `docs/`、`public/audio` |
| `tools/check-audio.mjs` | 0 | 1 | |
| `tools/prepare-stroke-corrections.mjs` | 0 | 3 | 写 corrections |
| `tools/prepare-textbook-pilot.py` | 1 | 3 | |
| `tools/prepare-reading-audio.py` | 1 | 2 | |
| `tools/prepare-audio-review.py` | 1 | 0 | |
| `tools/prepare-character-data.mjs` | 1 | 0 | 写 `public/characters` |
| `tools/generate-stroke-audio.py` | 1 | 1 | |
| `tools/import-user-audio.mjs` | 1 | 3 | |
| `tools/update-user-reading-audio-20261201.mjs` | 1 | 3 | 一次性脚本 |
| `tools/app-audio/catalog.mjs` | 0 | 2 | |
| `tools/app-audio/check-package.mjs` | 0 | 2 | 写原生资源 |
| `tools/audit-character-data.py` | 0 | 1 | |
| `tools/proofread-textbooks.py` | 0 | 1 | 已有 `--refs-dir` |
| `tools/render-grade1-stroke-review.py` | 0 | 1 | 一次性 |
| `tools/render-textbook-stroke-review.py` | 0 | 1 | |

**另外三类必须计入，原清单漏了**：

- `src/` 6 处静态 import 指向 `../../resources/...`：`platform/audio/native-audio.js`、`recorder/tasks.js`、`data/reading-audio.js`、`data/textbooks.js`、`engine/recognition/corrections.js` ×2。搬到 `web/src` 后要变成 `../../../data/resources/...`。
- `test/` 的静态 import：`base-path.test.js:9`、`textbooks.test.js:4-5`、`native-audio.test.js:8-9`、`reading.test.js`、`character-fixtures.test.js:13-14`。
- `tools/*.py` **10 个全部**用 `Path(__file__).resolve().parent.parent` 或 `parents[1]` 取根；其中 `generate-ark-reading-audio.py`、`generate-aliyun-reading-audio.py` 还读 `docs/拼音音节合成列表.json`、`.env`、`tts/`。搬家后 root 变成 `web/`，必须显式改为仓库根或接参数。

**一处纠错（原文档写错）**：`tools/build.mjs`、`test/base-path.test.js`、`check-textbooks.mjs` 的 `../src/...` **不因三者同向搬进 `web/` 而改变**，相对层级不变；真正变化的是指向仓库根其他顶层目录（`resources/`、`docs/`、`pinyin-record/`、`tts/`、`refs/`）的引用。

## 三、集中常量方案（降低 181 处改写的回归面）

不要逐处手改字符串，先建 `web/tools/paths.mjs`：

```js
import { fileURLToPath } from 'node:url';
import path from 'node:path';
const here = path.dirname(fileURLToPath(import.meta.url));   // web/tools
export const WEB = path.resolve(here, '..');                  // web/
export const ROOT = path.resolve(WEB, '..');                  // 仓库根
export const PUBLIC = path.join(WEB, 'public');
export const DATA = path.join(ROOT, 'data');
export const REFS = path.join(DATA, 'refs');
export const DOCS = path.join(ROOT, 'docs');
```

先把 `lib.mjs`、`app-audio/catalog.mjs` 这类被共用模块改成从 `paths.mjs` 取值，再批量替换同构脚本（7 个 `generate-trad-*-overlays.mjs`）。改完逐组跑对应测试，不追求一次性全绿。

Python 侧同理给 `tools/paths.py`（`ROOT = Path(__file__).resolve().parents[2]`），不要继续用 `parent.parent`。

## 四、`.gitignore` 映射（52 条含斜杠 = 40 条中间斜杠 + 12 条目录名）

原文档“52 条锚定规则”不准确：**只有含中间斜杠的 40 条是锚定的**，12 条是纯目录名（`node_modules/`、`.venv/`、`__pycache__/`、`dist/`、`dist-app/`、`dist-ssr/`、`.vscode/`、`.idea/`、`pinyin-record/`、`tts/`、`tmp/`、`.workbuddy/`），可匹配任意层级，搬家后继续有效，**不要机械加前缀**。

| 旧规则 | 处理 | 新规则 |
|---|---|---|
| `ios/App/Pods/`、`ios/App/build/`、`ios/DerivedData/`、`ios/App/App/public/`、`ios/App/App/capacitor.config.json`、`ios/App/App/SecureAudio/`、`ios/App/App/NativeAudioKey.swift` | **重写**（7 条） | 同上但前缀改 `capacitor/` |
| `android/.gradle/`、`android/app/.cxx/`、`android/app/build/`、`android/local.properties`、`android/app/src/main/assets/public/`、`android/app/src/main/assets/capacitor.config.json`、`android/app/src/main/assets/secure-audio/`、`android/app/src/main/java/net/icomes/bishun/NativeAudioKey.java`、`android/app/src/main/cpp/native_audio_key_material.cpp` | **重写**（9 条） | 同上但前缀改 `capacitor/` |
| `public/characters/` | **重写** | `web/public/characters/` |
| `test/data/` | **重写** | `web/test/data/` |
| `app/...`（20 条） | 保持 | 不变（Flutter 不进 `web/`） |
| 12 条目录名规则 | 保持 | 不变 |

**同一原子变更内完成**：先加新规则、再 `git mv`、再删旧规则；不能先删旧规则，否则中间窗口密钥材料无保护。

正例（必须命中）：

- `capacitor/ios/App/App/NativeAudioKey.swift`
- `capacitor/ios/App/App/SecureAudio/x.bin`
- `capacitor/android/app/src/main/cpp/native_audio_key_material.cpp`
- `capacitor/android/app/src/main/assets/secure-audio/x.bin`
- `capacitor/android/app/src/main/java/net/icomes/bishun/NativeAudioKey.java`
- `capacitor/ios/App/App/public/index.html`、`capacitor/android/app/src/main/assets/capacitor.config.json`（`cap sync` 生成）
- `web/public/characters/2.0.1/一.json`、`web/test/data/new-fixture.json`
- `capacitor/android/local.properties`

反例（不得命中）：

- `web/package.json`、`web/package-lock.json`、`package.json`、`package-lock.json`
- `web/public/audio/strokes/x.mp3`、`web/public/textbooks/*.json`
- `web/src/**`、`web/test/*.test.js`
- `capacitor/ios/App/App.xcodeproj/project.pbxproj`、`capacitor/android/gradlew`、`capacitor/android/app/src/main/java/**/MainActivity.java`
- `app/pubspec.lock`、`app/lib/**`

对**已跟踪**文件验证规则时用 `git check-ignore --no-index`，否则“已跟踪所以不显示”会造成假阴性；最后再查一次暂存区。

## 五、验收矩阵（防假绿）

| # | 命令/动作 | 通过标准 | 已知坑 |
|---|---|---|---|
| 1 | 干净 clone/worktree `npm ci`（根 workspaces） | 退出 0；`web`、`capacitor` 依赖可解析 | 不能只挪现有 `node_modules` |
| 2 | 生成字形后再跑依赖它的测试 | `web/public/characters/2.0.1` 已存在 | 该目录被忽略，干净克隆里没有 |
| 3 | `npm run build -w web` | 退出 0；`web/dist` 入口齐全 | 必须在 `web/` cwd 下，或显式 `--prefix` |
| 4 | `npm test -w web` | 全绿（ISS-0004 的既有失败单列） | |
| 5 | `npm run resources:check -w web` | 退出 0 | |
| 6 | `npm run app:build -w web` → `app:audio:check` | 产物是最新、加密音频完整 | 只跑 `cap sync` 会复制旧产物 |
| 7 | `cd capacitor && npx cap sync` + `--strict-sync` | 退出 0；无 plugin 缺失 | CLI 必须从 `capacitor/` 跑 |
| 8 | 两侧 clean build（Xcode `-project`/`-derivedDataPath`、Gradle `-p`） | 均成功 | 需显式工程与缓存路径 |
| 9 | 双端启动冒烟 + 音频播放 | iOS、Android 各一次 | 一次真机 ≠ 双端通过，未测的要写明 |
| 10 | `web/tools/build.mjs /bishun/` + `test/browser-base-path.mjs` | 子路径请求正确 | 需 CDP，**不在 `npm test` 内** |
| 11 | `npm run dev -w web` 页面冒烟 | 首页、教材 JSON、6 个跨 root 模块无 fs deny | 生产构建不能替代；如有拒绝，`server.fs.allow` 只加 `web/` 与 `data/resources` |
| 12 | `npm run docs:check` | **核对扫描的 Markdown 数量与预期一致** | 脚本以 `process.cwd()` 为根，在 `web/` 跑会只扫 `web/` 并假绿 |
| 13 | `python3 -m unittest discover ...`（入口以实际测试目录为准） | 通过；ISS-0004 单列 | 覆盖 `--refs-dir` 与新根路径 |
| 14 | 迁移后 `git status` | 无密钥材料、无 `web/ios`、`web/android` 意外目录 | `app-audio/prepare.mjs` 会按旧路径建目录 |

## 六、`refs/` 的物理位置（解决文档自相矛盾）

原文档 A5 说“不移动 `refs/` 目录本身”，目标树却写 `data/refs/`。统一口径：

- **阶段 A（已完成）**：`refs/` 物理位置不动，只加 `--refs-dir` 并做外部备份。
- **阶段 B（本清单）**：物理移动为 `data/refs/`，逻辑 ID 仍为 `refs/<文件名>`（`sourceHashes`、corrections、`prepare-*` 全部依赖这个逻辑前缀，不得改）。
- 脚本默认 `--refs-dir` 指向 `data/refs`；外部备份 `/Users/iver/Backups/bishun-refs-20261204/` 仍作为无 Git 副本的兜底。

## 七、未验证项（E3/E4，实施时必须关门）

- 依赖提升的实际布局与 `cap sync` 生成的 Gradle 相对路径；
- `vite dev` 是否真的拒绝跨 root 的 `/@fs/data/...` 请求；
- 移动后 Xcode/Android 工程内是否还有未发现的绝对路径；
- 真机音频与启动行为。

以上任何一项未测，都不得在 handoff 里写成“阶段 B 验证通过”。
