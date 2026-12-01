---
id: T-0015
title: 繁体优先队列第三批 40 字笔画覆盖层与读音
status: done
owner: "Claude Code"
reviewer: "Antigravity（独立评审，非 Claude Code）"
depends: [T-0010, T-0011, T-0012, T-0014]
scope:
  - docs/tasks/T-0015-trad-batch3-overlays-and-readings.md
  - tools/character-capabilities/generate-trad-batch3-overlays.mjs
  - public/character-capabilities/v1/manifest.json
  - public/character-capabilities/v1/characters/
  - src/web/character-readings-fallback.json
  - docs/reviews/20261201-trad-batch3-source-check.md
  - docs/验收记录/character-capabilities-baseline-20261124.json.gz
  - docs/验收记录/character-capabilities-baseline-20261124-summary.json
  - docs/验收记录/trad-stroke-review-queue.json
  - test/character-overlays.test.js
  - test/character-readings.test.js
  - test/trad-queue.test.js
  - test/character-package.test.js
  - docs/handoffs/20261201-claude-T-0015.md
---

## 目标

为繁体优先队列第三批 40 字（`頭 見 給 兒 聲 員 論 義 幾 認 變 總 結 場 計 資 區 隊 聽 達 強 難 設 記 類 據 邊 規 覺 術 領 傳 師 讓 識 導 爭 運 聯 濟`）补齐稀疏笔画名称覆盖层；对其中读音仍为 `unresolved` 的字补齐普通话／国语多音候选。名称与读音全部维持 `provisional`，不宣称教学审核。

## 范围与不做

- 以 `cnchar-trad@3.2.6` 为逐位候选，以 `public/characters/2.0.1/<char>.json` 的 `strokes.length` 和逐笔 `medians` 为当前字形对齐依据；含 `|` 逐位裁定，非歧义候选与字形不一致必须进入显式白名单并在来源核验文档记录。
- `点2` 等数字后缀按既有规则归一化并保留 raw；最终名称必须同时可在 v1/v2 笔画音频目录解析。
- manifest 和读音目录升至 `1.4.0`；覆盖层保留既有 53 字及 `glyph.resourceSetSha256`，逐字绑定 `glyphSha256`、`strokeCount` 与数据集，总计 93 字。
- 读音按 `moe-2021` 或标准普通话／国语候选补充，不删减已有候选。
- 重生成基线、summary 与队列；新增 40 字覆盖层、真实运行时消费、读音和出队回归。
- 不修改 `public/characters/`；不修改、暂存或回滚任务开始前已有未提交内容。
- 本轮 `--no-git-commit`，不创建提交。

## 验收标准

- [x] manifest 为 `1.4.0`，总计 93 字；本批 40 字全部 `complete`，名称及 meta 等长、非空且全部 `provisional`。
- [x] 来源核验文档记录每字来源、逐笔最终名称、全部 `|` 歧义裁定和无 `|` 候选与 `medians` 的显式差异。
- [x] 本批原 `unresolved` 读音均补齐，保留多音候选和 `provisional` 状态；读音目录为 `1.4.0`，schemaVersion 保持 1。
- [x] 基线门禁为 0 变更 / 0 回退 / 0 已批准；40 字均从队列移除。
- [x] 用户声明的能力层、打包、音频、资源、测试、构建、文档、语法与 whitespace 检查全部实际运行并记录真实结果。

## 独立评审结论（2026-12-01）

- Reviewer：Antigravity（独立评审，非 Claude Code）
- 结论：**通过（0 Blocker / 0 Major / 0 Minor）**
- 核验：已核查 `docs/reviews/20261201-trad-batch3-source-check.md` 中 15 字 18 处 `|` 歧义裁定与 9 字 12 处 `点2` 归一化；宿主实测 `check-baseline.mjs`（0 变更 / 0 回退）、`check-overlays.mjs`（v1.4.0 93 字 complete）、`check-readings.mjs`（v1.4.0 764 条）、`check-package.mjs`（`dist-app` 94 文件一致）及 46/46 专项单测全绿（`E1`）。
