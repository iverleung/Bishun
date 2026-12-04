# 阶段 B 迁移清单（可执行版 v0.3）

> 配套文档：`docs/仓库结构评估.md` 第五节（目标树与时机）、`docs/Flutter重写方案.md` 第 8 节。
> v0.3 变更：按 `920e289`（T-0022/T-0023 已落地）补四条编译期开关脚本的委托写法；路径基数复核仍为 107/128/53。基线见 `tmp/baseline-before-stageb.txt`（`920e289` 上 build/test 253·pass/resources:check 全绿）。
> **实施状态（2026-12-04）**：已执行完毕，提交 `2161e43`（主体）与 `5cc3ab3`（原生侧修复）。三项 E4 已实测关闭、`test/data/` 口径已修正，逐项证据见 `docs/仓库结构评估.md` 第十节。
> 本清单由 2026-12-04 独立评审（`docs/reviews/20261204-claude-stageb-review.md`）的 R1 blocker/major 与 R2 复核意见逐条改写而来。
> 证据口径：E1 已实测 / E2 官方文档或依赖源码 / E3 推断 / E4 未验证。

## 一、拓扑决策：根 npm workspaces（评审方案 B）

评审否掉了「`web/` 与 `capacitor/` 各自独立、依赖只装在 `web/node_modules`」的兄弟布局，理由是 Capacitor CLI 的实际行为（E2，本机 `@capacitor/cli` 源码）：

- `loadConfig()` 以 `process.cwd()` 为 app root，`webDirAbs = path.resolve(appRootDir, webDir)`；
- config 只从 cwd 下的 `capacitor.config.ts/.js/.json` 查找，**CLI 没有 `--config` 选项**（原文里的 `--config` 不成立，已删）；
- `checkPackage()` 要求 cwd 下存在 `package.json`；
- 平台包用 `require.resolve(..., { paths: [appRoot] })` 解析，只向上查找，**不会横向找到兄弟目录的 `node_modules`**。

因此选定：**仓库根保留一个私有 `package.json`（只有 `workspaces` 与委托脚本），`web/`、`capacitor/` 各自一个 workspace 包，依赖由 npm 提升到根 `node_modules`。**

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

**为什么不用评审方案 A（两个独立 npm 包）**：需两份 lockfile、两次 `npm ci`，而 `@capacitor/core` 同时被 Web 构建（`src/platform/audio/native-audio.js:1` 直接 import）与原生侧需要。单一 lockfile 只能保证解析到同一份安装结果，**不等于两个 manifest 只写一次版本**：

- `@capacitor/core` 要在 `web/package.json` 与 `capacitor/package.json` **各声明一次、版本必须相同**，由 `npm install` 写入同一 lockfile；
- `@capacitor/cli`、`@capacitor/android`、`@capacitor/ios` 只进 `capacitor/`；
- 升级时两处一起改，加一条校验（如构建前比对两份声明的 core 版本）防止静默漂移。

必须实测（E4，实施时关门）：

1. `npm install` 后依赖实际落在根 `node_modules` 还是 `capacitor/node_modules`；
2. `cap sync` 重新生成的 `capacitor/android/capacitor.settings.gradle` 里 `projectDir` 相对路径（`../node_modules/...` 还是 `../../node_modules/...`），**以生成结果为准，不手写**；
3. `capacitor/` 作为 cwd 时 `webDir: "../web/dist-app"` 能正确复制产物。

## 二、路径影响清单（E1，235 处 / 53 个文件）

**统计口径（唯一口径，可复现）**：`tools/` 与 `test/` 中，**引号（单/双/反引号）内出现 `public/` 或 `resources/` 路径段**的字符串字面量，含 `../` 前缀与非斜杠裸目录名。含注释内的字符串，属保守上界。

```bash
PP="['\"\`][^'\"]*public['\"/]"
RR="['\"\`][^'\"]*resources['\"/]"
grep -roE "$PP" tools test | wc -l    # 107
grep -roE "$RR" tools test | wc -l    # 128
{ grep -rlE "$PP" tools test; grep -rlE "$RR" tools test; } | sort -u | wc -l   # 53
```

结果：`public` **107 处**、`resources` **128 处**，合计 **235 处 / 53 个文件**。实施时把命令与原始输出存到 `tmp/stageb-paths.txt`。

> 口径演进说明：v0.1 的“181 处/60 文件”是三种正则混算＋估算文件数，不可复现；v0.2 的“208 处/53 文件”改用精确前缀正则，但其中的 `../` 字面量会被 `check-doc-links` 的 Markdown 链接正则（方括号紧跟圆括号）误判为链接。现口径改用“引号内包含路径段”的保守上界，数字以本节命令为准。

| 文件 | public | resources |
|---|---|---|
| `test/app-audio-package.test.js` | 10 | 3 |
| `test/base-path.test.js` | 0 | 1 |
| `test/browser-print.mjs` | 0 | 1 |
| `test/browser-reading.mjs` | 0 | 1 |
| `test/browser-stroke-speech.mjs` | 1 | 0 |
| `test/browser-system-strokes.mjs` | 0 | 1 |
| `test/browser-textbook-all-volumes.mjs` | 0 | 1 |
| `test/browser-textbook-volumes.mjs` | 0 | 1 |
| `test/browser-textbook-words.mjs` | 0 | 1 |
| `test/browser-touch-focus.mjs` | 1 | 0 |
| `test/character-fixtures.test.js` | 0 | 2 |
| `test/character-overlays.test.js` | 24 | 21 |
| `test/character-package.test.js` | 5 | 0 |
| `test/helpers/practice-input.mjs` | 1 | 0 |
| `test/names.test.js` | 4 | 7 |
| `test/native-audio.test.js` | 0 | 2 |
| `test/reading.test.js` | 0 | 13 |
| `test/stroke-coverage.test.js` | 3 | 7 |
| `test/test_textbook_proofread.py` | 0 | 6 |
| `test/textbooks.test.js` | 0 | 6 |
| `tools/app-audio/catalog.mjs` | 0 | 2 |
| `tools/app-audio/check-package.mjs` | 2 | 2 |
| `tools/app-audio/prepare.mjs` | 1 | 0 |
| `tools/audit-character-data.py` | 0 | 1 |
| `tools/character-capabilities/check-overlays.mjs` | 2 | 0 |
| `tools/character-capabilities/check-package.mjs` | 3 | 0 |
| `tools/character-capabilities/generate-trad-batch2-overlays.mjs` | 3 | 2 |
| `tools/character-capabilities/generate-trad-batch3-overlays.mjs` | 3 | 2 |
| `tools/character-capabilities/generate-trad-batch4-overlays.mjs` | 3 | 2 |
| `tools/character-capabilities/generate-trad-batch5-overlays.mjs` | 3 | 2 |
| `tools/character-capabilities/generate-trad-batch6-overlays.mjs` | 5 | 2 |
| `tools/character-capabilities/generate-trad-batch7-overlays.mjs` | 6 | 2 |
| `tools/character-capabilities/generate-trad-overlays.mjs` | 4 | 2 |
| `tools/character-capabilities/lib.mjs` | 2 | 2 |
| `tools/character-capabilities/review-trad-batch7-matches.mjs` | 2 | 0 |
| `tools/check-audio.mjs` | 1 | 1 |
| `tools/check-reading-audio.mjs` | 3 | 2 |
| `tools/check-reading-coverage.mjs` | 0 | 3 |
| `tools/check-stroke-coverage.mjs` | 1 | 3 |
| `tools/check-textbooks.mjs` | 1 | 2 |
| `tools/check-user-audio.mjs` | 3 | 3 |
| `tools/create-audio-catalog.mjs` | 1 | 1 |
| `tools/generate-stroke-audio.py` | 1 | 1 |
| `tools/import-user-audio.mjs` | 1 | 3 |
| `tools/prepare-audio-review.py` | 1 | 0 |
| `tools/prepare-character-data.mjs` | 1 | 0 |
| `tools/prepare-reading-audio.py` | 1 | 2 |
| `tools/prepare-stroke-corrections.mjs` | 1 | 3 |
| `tools/prepare-textbook-pilot.py` | 1 | 3 |
| `tools/proofread-textbooks.py` | 0 | 1 |
| `tools/render-grade1-stroke-review.py` | 0 | 1 |
| `tools/render-textbook-stroke-review.py` | 1 | 1 |
| `tools/update-user-reading-audio-20261201.mjs` | 1 | 3 |

### 2.1 `src/` 静态 import：6 处 resources + 1 处 docs，深度不同，**不能统一改写**（E2）

| 文件 | 当前 | 阶段 B 后 |
|---|---|---|
| `src/recorder/tasks.js:2` | `../../resources/...` | `../../../data/resources/...` |
| `src/data/reading-audio.js:1` | `../../resources/...` | `../../../data/resources/...` |
| `src/data/textbooks.js:1` | `../../resources/...` | `../../../data/resources/...` |
| `src/platform/audio/native-audio.js:2` | `../../../resources/...` | `../../../../data/resources/...` |
| `src/engine/recognition/corrections.js:3-4` | `../../../resources/...` ×2 | `../../../../data/resources/...` ×2 |
| `src/recorder/tasks.js:1` | `../../docs/拼音音节合成列表.json` | `../../../docs/拼音音节合成列表.json` |

因此 `vite dev` 冒烟不能只覆盖 `data/resources`，还必须覆盖这个 `docs/` JSON；`server.fs.allow` 的最小集是 `web/`、`data/resources`、`docs/`（后者只到该文件所在目录亦可）。

### 2.2 `tools/app-audio/`：root 与原生路径必须改脚本，不能靠验收兜底（E2）

- `check-package.mjs:7`：`const projectRoot = path.resolve(import.meta.dirname, '../..')` —— 现在等于仓库根；文件搬进 `web/tools/app-audio/` 后 `../..` 变成 `web/`，必须改成显式的 `ROOT`（仓库根）与 `CAPACITOR`（`capacitor/`）。
- 同文件 `:8-12` 硬编码 `ios/App/App/NativeAudioKey.swift`、`android/app/src/main/cpp/native_audio_key_material.cpp`，要改为相对 `CAPACITOR`。
- `prepare.mjs` 有同类 root 与写入路径：不改会按旧相对路径在 `web/` 下重建一套 `ios/`、`android/` 并把密钥材料写进去。

### 2.3 `test/` 静态 import（搬家后指向 `data/resources`）

`base-path.test.js:9`、`textbooks.test.js:4-5`、`native-audio.test.js:8-9`、`reading.test.js`、`character-fixtures.test.js:13-14`。Node 测试里的 cwd 字符串与临时 fixture 布局要一起处理。

### 2.4 Python：10 个文件全部以脚本位置取根（E1）

`tools/*.py` 全部用 `Path(__file__).resolve().parent.parent` 或 `parents[1]`。其中 `generate-ark-reading-audio.py`、`generate-aliyun-reading-audio.py` 还读 `docs/拼音音节合成列表.json`、`.env`、`tts/`。搬到 `web/tools` 后 root 变成 `web/`，必须统一改为 `parents[2]` 或接参数。

**处置状态（不留“全部”却无动作的模糊表述）**：

| 类别 | 处置 |
|---|---|
| 常规构建/检查脚本（`check-*`、`prepare-*`、`generate-stroke-audio.py`、`proofread-textbooks.py`、`prepare-textbook-pilot.py`） | 迁移 + 改路径 + 纳入验收 |
| 一次性历史脚本（`update-user-reading-audio-20261201.mjs`、`render-grade1-stroke-review.py`、`render-textbook-stroke-review.py`） | 迁移 + 改路径，**不纳入常规验收**，在文件头注明“一次性，参数需手工指定” |
| `generate-ark-*`／`generate-aliyun-*`（需网络与真实凭据） | 迁移 + 改路径；凭据与外网计费请求不在本任务内执行（项目安全红线） |

### 2.5 一处纠错（原文档写错）

`tools/build.mjs`、`test/base-path.test.js`、`check-textbooks.mjs` 的 `../src/...` **不因三者同向搬进 `web/` 而改变**，相对层级不变；真正变化的是指向仓库根其他顶层目录（`resources/`、`docs/`、`pinyin-record/`、`tts/`、`refs/`）的引用。

## 三、集中常量方案（降低 235 处改写的回归面）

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
export const CAPACITOR = path.join(ROOT, 'capacitor');        // 原生侧
```

- 先改被共用模块（`character-capabilities/lib.mjs`、`app-audio/catalog.mjs`、`app-audio/check-package.mjs`），再批量替换 7 个同构 `generate-trad-*-overlays.mjs`；
- 每改一组立刻跑对应测试，不追求一次性全绿；
- Python 侧同理给 `web/tools/paths.py`（`ROOT = Path(__file__).resolve().parents[2]`），不要继续用 `parent.parent`。

## 四、`.gitignore` 映射（52 条含斜杠 = 40 条中间斜杠 + 12 条目录名）

原文档“52 条锚定规则”不准确：**只有含中间斜杠的 40 条是锚定的**，12 条是纯目录名（`node_modules/`、`.venv/`、`__pycache__/`、`dist/`、`dist-app/`、`dist-ssr/`、`.vscode/`、`.idea/`、`pinyin-record/`、`tts/`、`tmp/`、`.workbuddy/`），可匹配任意层级，搬家后继续有效，**不要机械加前缀**。

40 条中间斜杠规则的归属（E1，合计 7 + 9 + 2 + 22 = 40）：

| 旧规则 | 处理 | 新规则 |
|---|---|---|
| `ios/App/Pods/`、`ios/App/build/`、`ios/DerivedData/`、`ios/App/App/public/`、`ios/App/App/capacitor.config.json`、`ios/App/App/SecureAudio/`、`ios/App/App/NativeAudioKey.swift`（**7 条**） | **重写** | 同前缀改 `capacitor/` |
| `android/.gradle/`、`android/app/.cxx/`、`android/app/build/`、`android/local.properties`、`android/app/src/main/assets/public/`、`android/app/src/main/assets/capacitor.config.json`、`android/app/src/main/assets/secure-audio/`、`android/app/src/main/java/net/icomes/bishun/NativeAudioKey.java`、`android/app/src/main/cpp/native_audio_key_material.cpp`（**9 条**） | **重写** | 同前缀改 `capacitor/` |
| `public/characters/` | **重写** | `web/public/characters/` |
| `test/data/` | **重写** | `web/test/data/` |
| `app/...`（**22 条**） | 保持 | 不变（Flutter 不进 `web/`） |
| 12 条目录名规则 | 保持 | 不变 |

**同一原子变更内完成**：先加新规则、再 `git mv`、最后删旧规则；不能先删旧规则，否则中间窗口密钥材料无保护。

正例（必须命中）：

- `capacitor/ios/App/App/NativeAudioKey.swift`、`capacitor/ios/App/App/SecureAudio/x.bin`
- `capacitor/android/app/src/main/cpp/native_audio_key_material.cpp`
- `capacitor/android/app/src/main/assets/secure-audio/x.bin`
- `capacitor/android/app/src/main/java/net/icomes/bishun/NativeAudioKey.java`
- `capacitor/ios/App/App/public/index.html`、`capacitor/android/app/src/main/assets/capacitor.config.json`（`cap sync` 生成）
- `web/public/characters/2.0.1/一.json`、`web/test/data/new-fixture.json`
- `capacitor/android/local.properties`

反例（不得命中）：

- `package.json`、`package-lock.json`、`web/package.json`、`capacitor/package.json`
- `web/public/audio/strokes/x.mp3`、`web/public/textbooks/*.json`
- `web/src/**`、`web/test/*.test.js`
- `capacitor/ios/App/App.xcodeproj/project.pbxproj`、`capacitor/android/gradlew`、`capacitor/android/app/src/main/java/**/MainActivity.java`
- `app/pubspec.lock`、`app/lib/**`

对**已跟踪**文件验证规则时用 `git check-ignore --no-index`，否则“已跟踪所以不显示”会造成假阴性；最后再查一次暂存区。

## 五、代码与配置改动项（除搬文件之外必须改的东西）

1. **根脚本委托**（唯一入口，写进根 `package.json`）：

```
"build":       "npm run build -w web"
"test":        "npm run test -w web"
"resources:check": "npm run resources:check -w web"
"app:build":   "npm run app:build -w web"
"app:sync":    "npm run app:build -w web && npm run sync -w capacitor"
"app:ios":     "npm run ios -w capacitor"
"app:android": "npm run android -w capacitor"
"docs:check":  "node web/tools/check-doc-links.mjs --root ."
"app:build:readings": "VITE_APP_READING_AUDIO=1 npm run app:build -w web"
"app:build:saved":    "VITE_APP_SAVED_LIBRARY=1 npm run app:build -w web"
"app:build:full":     "VITE_APP_READING_AUDIO=1 VITE_APP_SAVED_LIBRARY=1 npm run app:build -w web"
"app:audio:check:readings": "VITE_APP_READING_AUDIO=1 npm run app:audio:check -w web"
```

后四条来自 `920e289`（T-0022/T-0023）新增的编译期开关（`VITE_APP_READING_AUDIO`、`VITE_APP_SAVED_LIBRARY`）。委托时**环境变量必须与 `-w web` 写在同一条命令里**，不能改写成“先设变量再单独委托”，否则开关丢失，构建会静默退回默认值（App 关、Web 开），产物体积与音频门禁都对不上。

`capacitor/package.json` 的 `sync`/`ios`/`android` 分别执行 `cap sync`、`cap open ios`、`cap open android`（cwd 天然是 `capacitor/`）。

2. **`tools/check-doc-links.mjs` 的扫描根与排除集**：现在以 `process.cwd()` 为根、只按目录名排除 `.git`/`node_modules`/`dist`。搬进 `web/` 后若在 `web/` 跑只会扫 `web/` 并**假绿**。

   - 根：新增 `--root` 参数（默认由 `ROOT` 常量指向仓库根），所有扫描与相对链接校验都基于该根。
   - 排除：现有实现是**按目录名命中即跳过**，因此不能用带 `/` 的相对路径直接塞进集合。两种写法二选一：① 统一按目录名扩展 `excluded`：`dist`、`dist-app`、`build`、`.dart_tool`、`Pods`、`DerivedData`、`.gradle`、`.symlinks`、`ephemeral`、`node_modules`；② 改为基于仓库相对路径的前缀匹配，逐一列 `web/dist`、`web/dist-app`、`app/build`、`app/.dart_tool`、`app/ios/Pods`、`app/android/**/build`、`capacitor/ios/App/Pods`、`capacitor/ios/DerivedData`、`capacitor/android/.gradle`、`capacitor/android/app/build`。推荐 ①，与现有实现一致。
   - 验收：固定根后核对**扫描文件数量**与链接结果，不只退出码。

3. **主动文档同步**：`README.md`、`AGENTS.md`（目录归属表与命令）、`docs/仓库结构说明.md`、相关任务卡。历史 handoff/review 不重写。

4. **`.gitignore`**：见第四节。

5. **`capacitor.config.json`**：`webDir` 改 `"../web/dist-app"`（仅在 cwd 为 `capacitor/` 时成立）。

6. **`vite.config.js`**：按实测需要加最小 `server.fs.allow`（`web/`、`data/resources`、`docs/`）。

7. **`.venv` 与数据目录位置（已定）**：
   - `.venv` **留在仓库根**（12 条目录名规则已覆盖），从 `web/` 调用写成 `../.venv/bin/python`，或由根脚本统一 `exec`；
   - `tts/`、`pinyin-record/` 物理迁入 `data/`（目录名规则仍命中，无需加前缀）；
   - `refs/` 迁入 `data/refs/`（见第七节），逻辑 ID 不变；
   - 外部备份路径不变：`/Users/iver/Backups/bishun-refs-20261204/`、`/Users/iver/Backups/bishun-pinyin-record-20261204/`。

## 六、验收矩阵（防假绿）

| # | 命令/动作 | 通过标准 | 已知坑 |
|---|---|---|---|
| 1 | 干净 clone/worktree，仓库根 `npm ci` | 退出 0；`web`、`capacitor` 依赖可解析 | 不能只挪现有 `node_modules` |
| 2 | 生成字形后再跑依赖它的测试 | `web/public/characters/2.0.1` 存在 | 该目录被忽略，干净克隆里没有 |
| 3 | 仓库根 `npm run build -w web` | 退出 0；`web/dist` 入口齐全 | 不要混用“必须 cd web”与 `-w` 两种口径 |
| 4 | 仓库根 `npm test -w web` | 全绿（ISS-0004 既有失败单列） | |
| 5 | 仓库根 `npm run resources:check -w web` | 退出 0 | |
| 6 | 仓库根 `npm run app:build -w web` → `npm run app:audio:check -w web` | 产物最新、加密音频完整 | 只跑 `cap sync` 会复制旧产物 |
| 7 | 仓库根 `npm run sync -w capacitor`（等价于在 `capacitor/` 内跑 `cap sync`） | 退出 0；无 plugin 缺失 | 不要从仓库根裸跑 `cap sync` |
| 8 | 音频检查器 strict 模式：`node web/tools/app-audio/check-package.mjs --strict-sync` | 退出 0 | `--strict-sync` 是该脚本参数，**不是** `cap sync` 参数 |
| 9 | 两侧 clean build（Xcode `-project`/`-scheme`/`-derivedDataPath`、Gradle `-p`） | 均成功 | 必须显式工程与缓存路径 |
| 10 | 双端启动冒烟 + 音频播放 | iOS、Android 各一次 | 一次真机 ≠ 双端通过；未测的必须写明 |
| 11 | `cd web && node tools/build.mjs /bishun/`，再跑 `test/browser-base-path.mjs`（CDP 前置） | 子路径请求正确 | `build.mjs` 未显式设 Vite `root`/`configFile`，**cwd 必须是 `web/`**；不在 `npm test` 内 |
| 12 | `npm run dev -w web` 页面冒烟 | 首页、教材 JSON、6 处 resources、`docs/拼音音节合成列表.json` 均无 fs deny | 生产构建不能替代 |
| 13 | `npm run docs:check` | 退出 0 **且**扫描 Markdown 数量与预期一致 | 根未固定会假绿 |
| 14 | `python3 -m unittest discover`（入口以实际测试目录为准） | 通过；ISS-0004 单列 | 覆盖 `--refs-dir` 与新根路径 |
| 15 | 迁移后 `git status` | 无密钥材料、无 `web/ios`、`web/android` 意外目录 | `app-audio/prepare.mjs` 会按旧路径建目录 |

## 七、`refs/` 的物理位置（解决文档自相矛盾）

- **阶段 A（已完成）**：`refs/` 物理位置不动，只加 `--refs-dir` 并做外部备份。
- **阶段 B（本清单）**：物理移动为 `data/refs/`，逻辑 ID 仍为 `refs/<文件名>`（`sourceHashes`、corrections、`prepare-*` 全部依赖这个逻辑前缀，不得改）。
- 脚本默认 `--refs-dir` 指向 `data/refs`；外部备份 `/Users/iver/Backups/bishun-refs-20261204/` 仍作为无 Git 副本的兜底。

## 八、未验证项（E3/E4，实施时必须关门）

- 依赖提升的实际布局与 `cap sync` 生成的 Gradle 相对路径；
- `vite dev` 是否真的拒绝跨 root 的 `/@fs/data/...` 与 `/@fs/docs/...` 请求；
- 移动后 Xcode/Android 工程内是否还有未发现的绝对路径；
- 真机音频与启动行为。

以上任何一项未测，都不得在 handoff 里写成“阶段 B 验证通过”。
