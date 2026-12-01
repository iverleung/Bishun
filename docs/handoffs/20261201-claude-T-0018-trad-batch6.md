# 交接：T-0018 — Claude Code — 2026-12-01

## 已完成事项

1. 为繁体第六批 76 字新增稀疏笔画名称覆盖层，共 **1,093 笔**；全部完整但保持 `provisional`，逐字绑定当前 glyph SHA-256、笔数及 `cnchar-trad-order` 数据集。
2. 新增可重放生成与来源文档脚本，固定 `cnchar-trad@3.2.6` 原始候选；所有名称与当前 `public/characters/2.0.1` 同索引 medians 对齐，队列更新后重放仍成功。
3. 记录 **25 字 30 处** `|` 歧义裁定；`戶 聞 劍 縣 飯 脫 鎮` 共 **7 字 15 处**非歧义候选与 medians 差异均进入显式 `mediansOverrides` 白名单。**16 处**数字后缀保留 raw 并归一化。最终名称均可由 v1/v2 笔画音频目录解析。
4. manifest 由 `1.6.0` 升至 **`1.7.0`**，由 203 增至 **279 字**，保留原有 4 个数据集和 `glyph.resourceSetSha256=e6e8b67a4937133e114c72a658e20a12a132739e6ebfcc124a5e8e9d3adad041`。
5. 本批原队列中 56 字读音为 `unresolved`，已全部补齐；读音目录由 844 增至 **900 字**，新增 **64 个候选**，其中 8 个新增多音字为 `麗 監 漸 縣 澤 鮮 孫 戲`。全部保持 `provisional`，其余 20 字原读音不改写。
6. 重生成基线：笔画 complete **5767 → 5843（+76）**、partial **1245 → 1245**、unresolved **2562 → 2486（-76）**；已命名位置 **73891 → 74984（+1093）**，有笔画音频字符 **7012 → 7088（+76）**。
7. 读音 resolved **7657 → 7713（+56）**、unresolved **1917 → 1861（-56）**；single **6692 → 6740（+48）**、multiple **965 → 973（+8）**，候选总数 **8788 → 8852（+64）**。`readingCharactersWithAudio` 当前为 7661，但该值也受并行拼音录音任务影响，不归因于本批。
8. 队列由 **100 → 24** 项（现 24 unresolved、0 partial），缺名位置 **1491 → 398（-1093）**；76 字全部出队，余下仅为 `為 過 務 權 萬 觀 臺 華 歷 護 蘇 蘭 驚 藥 歡 獲 養 藝 塊 夢 舊 葉 諾 莊` 24 个笔数不匹配字。
9. 更新四个专项测试，覆盖本批全部 76 字的 schema、哈希、音频名称、真实 `CharacterStore.load()` 消费、读音与出队；包文件数由 204 更新为 **280**。
10. 未创建 Git 提交，未暂存、回滚或修改任务开始前已有原生音频、图标、splash、拼音录音等未提交内容；`public/characters/` 无 diff。

## 当前状态

- 最新提交仍为 `8f4d621`；本任务 `--no-git-commit`，没有提交、暂存或其他 Git 写操作。
- 全量 `npm test` **241/241 通过**，Web/App 构建及能力、音频、资源、文档检查通过。
- `dist/`、`dist-app/` 为按要求生成的 gitignored 构建产物。`dist-app` 能力包为 v1.7.0、280 文件且 SHA-256 一致。
- 当前工作区另有原生 App 同步产物，iOS/Android 能力包仍为 v1.6.0；它们不在本任务写权限内，未同步。详见包检查结果。
- 任务卡保持 `in_progress`，等待不同于 Claude Code 的独立 Reviewer；不得把名称或读音升级为 `verified`。

## 下一步建议

1. 由独立 Reviewer 重点复核 25 字的 30 处 `|` 裁定，以及 `戶 聞 劍 縣 飯 脫 鎮` 的 15 处显式差异；来源文档列出全部最终名称和对应 medians 方向证据。
2. 对 56 字新增读音逐条核对教育部《重编国语辞典修订本》2021 官方条目，尤其 `麗 監 漸 縣 澤 鮮 孫 戲` 的次要候选；本轮未联网逐条查询官方页面，来源文档标为 E4。
3. 由具备原生目录写权限的 Owner 在下一次 App 同步后重跑 `npm run capabilities:package:check`；当前旧原生包是唯一未通过的检查项。
4. 剩余 24 字存在字典／字形笔数不匹配，不能沿用本批生成方式强行补齐，需另行确认字形或来源。

## 阻塞 / 待决问题

- 本任务实现、Web/App 构建与测试无阻塞。
- **包检查未全绿：** `dist-app` 通过；iOS、Android 因已有目录仍是 v1.6.0 而失败。当前角色不可写原生目录，按边界未执行同步。
- 独立语义复核、教育部官方条目逐条复核、教学审核及音频听审尚未完成；自动化完整性检查不能替代这些工作。

## 修改的文件清单

- `docs/tasks/T-0018-trad-batch6-overlays-and-readings.md`（新增）
- `tools/character-capabilities/generate-trad-batch6-overlays.mjs`（新增，可重放生成覆盖层、读音、manifest 与来源文档）
- `public/character-capabilities/v1/manifest.json`（v1.7.0，新增 76 字）
- `public/character-capabilities/v1/characters/` 下新增 76 个逐字文件：
  - `5287.json`、`528d.json`、`5712.json`、`58de.json`、`5967.json`、`5b6b.json`、`5bae.json`、`5be7.json`
  - `5bf6.json`、`5c0b.json`、`5cf6.json`、`5ee0.json`、`616e.json`、`6232.json`、`6236.json`、`640d.json`
  - `6416.json`、`64c7.json`、`6557.json`、`69cd.json`、`6a13.json`、`6b50.json`、`6b78.json`、`6e1b.json`
  - `6e2c.json`、`6ec5.json`、`6f38.json`、`6fa4.json`、`7063.json`、`723a.json`、`756b.json`、`7642.json`
  - `76e3.json`、`790e.json`、`7d19.json`、`7d72.json`、`7df4.json`、`7e23.json`、`8056.json`、`805e.json`
  - `812b.json`、`81e8.json`、`8266.json`、`88dc.json`、`8a0e.json`、`8a13.json`、`8a55.json`、`8a5e.json`
  - `8a69.json`、`8af8.json`、`8b00.json`、`8b02.json`、`8b1d.json`、`8ca8.json`、`8cb4.json`、`8d95.json`
  - `8f09.json`、`8f38.json`、`907a.json`、`9109.json`、`91cb.json`、`92b7.json`、`9304.json`、`93ae.json`
  - `9418.json`、`9670.json`、`96dc.json`、`9802.json`、`9806.json`、`984d.json`、`9867.json`、`98ef.json`
  - `9928.json`、`9b6f.json`、`9bae.json`、`9e97.json`
- `src/web/character-readings-fallback.json`（v1.7.0，新增 56 字、64 个候选）
- `docs/reviews/20261201-trad-batch6-source-check.md`（新增）
- `docs/验收记录/character-capabilities-baseline-20261124.json.gz`（重生成）
- `docs/验收记录/character-capabilities-baseline-20261124-summary.json`（重生成）
- `docs/验收记录/trad-stroke-review-queue.json`（重生成）
- `test/character-overlays.test.js`、`test/character-readings.test.js`、`test/trad-queue.test.js`、`test/character-package.test.js`（更新版本、统计及本批回归）
- `docs/handoffs/20261201-claude-T-0018-trad-batch6.md`（本文件）

## 验证结论

| 命令／检查 | 真实结果 | 证据 |
|---|---|---|
| `node --test tools/character-capabilities/generate-trad-batch6-overlays.mjs` | 初次生成与队列更新后的重放均成功；候选、哈希、笔数、歧义、差异白名单、读音及音频检查通过 | E1 |
| `npm run capabilities:baseline` | 重生成成功；complete 5843 / partial 1245 / unresolved 2486；knownStrokeSlots 74984 | E1 |
| `npm run capabilities:queue` | 重生成成功；24 项，24 unresolved / 0 partial，398 个缺名位置 | E1 |
| `npm run capabilities:check` | 通过；9574 字，变更 0 / 回退 0 / 已批准 0 | E1 |
| `npm run capabilities:overlays:check` | 通过；v1.7.0，279 字、4 数据集，全部 complete | E1 |
| `npm run capabilities:readings:check` | 通过；v1.7.0，900 条 provisional 读音记录 | E1 |
| `node tools/build.mjs --app` | 通过；Vite 72 个模块，生成 `dist-app`，仅既有 chunk-size 警告 | E1 |
| `npm run capabilities:package:check` | **退出 1**；`dist-app` v1.7.0、280 文件一致；iOS/Android 仍为 v1.6.0，各自 manifest 漂移并缺本批 76 文件 | E1 |
| 四个专项测试文件的 `node --test` | **51/51 通过，0 失败** | E1 |
| `npm test` | **241/241 通过**；前置 V3 48/48 字、233/233 笔通过 | E1 |
| `npm run audio:strokes:check` | 通过；701 字修正与 2983 教材字严格覆盖，0 缺名、0 缺音频、0 数量不符 | E1 |
| `npm run resources:check` | 通过；9574 字，原始 32244361 bytes，gzip 14421146 bytes | E1 |
| `npm run build` | 通过；全部 prebuild 门禁通过，Vite 72 个模块构建成功，仅既有 chunk-size 警告 | E1 |
| 生成脚本及四个改动测试的 `node --check` | 均无输出，通过 | E1 |
| `npm run docs:check` | 通过；138 份 Markdown 本地相对链接可解析，`git diff --check` 无输出 | E1 |
| `git diff -- public/characters` | 无输出，确认未修改字形源文件 | E1 |

## 遗留资源确认

- 无后台服务或测试进程；包测试创建的临时目录均由测试清理。
- `dist/`、`dist-app/` 是忽略的构建产物；未修改原生目录。
- 原始录音、原生音频、图标、splash 及其他既有未提交内容均保留；未读取或写入任何凭据文件，未执行 Git add／commit／push。
