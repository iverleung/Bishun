# 交接：T-0024 — Doubao/doubao — 2026-12-04（阶段 B 执行）

## 已完成事项

- 建立根 npm workspaces（`web`、`capacitor`），根 `package.json` 只保留 `workspaces` 与委托脚本；单一 `package-lock.json`。
- 物理搬迁：`web/`（`index.html`、`src`、`public`、`print`、`preview`、`legacy`、`record`、`test`、`tools`、`vite.config.js`、`dist`、`dist-app`）；`capacitor/`（`ios`、`android`、`capacitor.config.json`）；`data/`（`resources`、`refs`、`tts`、`pinyin-record`）；`archive/`（`backup_static`、`STROKE_REFERENCE.md`、规范 PDF）。
- 路径改写：`src` 数据 import 按深度分别指向 `data/resources`；`tools`/`test` 的 `resources`、`docs` 引用改为相对 `web` 根；Python 统一 `parents[2]`。
- 原生壳定位显式注入：`checkPackage({root, nativeRoot, dataRoot})`、`checkCapabilityPackages({rootDirectory, nativeRootDirectory})`；密钥材料检查改用仓库根做 cwd。
- 依赖解析改为 `import.meta.resolve` 与 `createRequire`，不再拼 `node_modules` 相对路径。
- `.gitignore` 按「先加新规则 → 搬迁 → 删旧规则」执行；删除失效的 `test/data/` 整体规则（48 个 fixture 受版本控制，原先会被误清）。
- `check-doc-links` 增加 `--root`（默认仓库根）；`vite.config.js` 增加 `server.fs.allow` 放行 `data/` 与 `docs/`。
- 文档同步：`README.md`、`AGENTS.md`、`docs/仓库结构说明.md`、`docs/仓库结构评估.md`（新增第十节）、`docs/阶段B迁移清单.md`。

## 当前状态

- 最后提交：`53a2ca5`（文档）；功能提交 `2161e43`（主体）、`5cc3ab3`（原生侧修复）。
- 工作区干净，无未提交文件。
- 构建与测试均通过（见「验证结论」）。全部提交未 push。

## 下一步建议

1. 进入 M0：`flutter create app`，随后复测 `.gitignore` 正反例（尤其模板内层 `.gitignore` 是否会忽略 Gradle wrapper jar）。
2. M1 的 `build-pack.mjs` 用 `--glyphs-dir data/../web/public/characters/2.0.1` 与 `--refs-dir data/refs`；`web/public/characters` 留在原位，未搬。
3. 若要跑双端原生构建，用 `npm run app:ios`／`app:android`（cwd 为 `capacitor/`），不要从 `web/` 内拼路径。

## 阻塞 / 待决问题

- `ISS-0004`（`proofread-textbooks.py --check` 在「一年级上册 row 49」source lesson/type mismatch）仍未定位；本次未跑该脚本，基线也不含它。搬迁后同样不跑，不要用「253 全绿」掩盖。
- `ISS-0005`（README 超前于依赖提交）现在具备关闭条件，但未核对措辞，留给下次一并处理。
- `docs/product/capacitor-app.md` 仍是 T-0022/T-0023 的口径，尚未回写 D1–D5 与 Flutter 决策。

## 修改的文件清单

- 新增：`web/package.json`、`capacitor/package.json`、`web/tools/paths.mjs`、`web/tools/paths.py`。
- 搬迁：2382 个文件以 rename 形式迁移（见 `git show --stat 2161e43`）。
- 改写：`web/src/{recorder/tasks.js,data/reading-audio.js,data/textbooks.js,platform/audio/native-audio.js,engine/recognition/corrections.js}`；`web/tools/**`（30 个 JS + 10 个 Python）；`web/test/**`（含 3 个 fake-root 测试）；`web/vite.config.js`；`capacitor/capacitor.config.json`；`capacitor/android/capacitor.settings.gradle`（cap sync 生成）；`.gitignore`；`package.json`；`package-lock.json`；6 个 `docs/*.md` 链接修正；`README.md`、`AGENTS.md`。

## 验证结论

- `npm install --offline` → 549 ms 完成，未重新下载；lock 170 → 174 包（E1）。
- `npm test` → 253/253，0 fail，与 `920e289` 基线一致（E1）。
- `npm run build` → 通过，Web 主包 686.26 kB，与归拢前一致（E1）。
- `npm run app:build` → 主包 82.97 kB（readings off），31 条密文（E1）。
- `npm run app:audio:check` → PASS；`cap sync` 后 `--strict-sync` → PASS（E1）。
- `npm run resources:check` → 9574 字、32,244,361 bytes，与搬迁前一致（E1）。
- `npm run docs:check` → 161 份 Markdown 全通（E1）。
- ignore 正反例 → 30/30（`tmp/stageb-ignore.txt`，E1）。
- `cap sync` 生成的 `capacitor.settings.gradle` → `projectDir = ../../node_modules/@capacitor/android/capacitor`（E1）。
- 未验证：双端 Xcode／Gradle 实际 clean build、`vite dev` 下 `server.fs.allow` 的真实 403 边界、iOS／Android 真机运行（E4，留给 M0 之后）。

## 遗留资源确认

- 无后台进程；`web/ios`、`web/android` 误生成的密文目录已删除，重跑后不再复发。
- `tmp/` 下保留：`baseline-before-stageb.txt`、`stageb-ignore.txt`、`paths-inventory.txt`、`fixpaths*.py`、`fix-native.py`、`baseline.sh`、`verify-ignore.sh`（均为本地证据，不入 Git）。
- `web/dist`、`web/dist-app`、`data/tts`、`data/pinyin-record`、原生 public／密钥均被 ignore，未入库。
