---
id: T-0019
title: 繁体优先队列第七批 24 字笔数不一致覆盖层与读音
status: done
owner: "Claude Code"
reviewer: "Antigravity（独立评审，非 Claude Code）"
depends: [T-0008, T-0010, T-0011, T-0012, T-0014, T-0015, T-0016, T-0017, T-0018]
scope:
  - docs/tasks/T-0019-trad-batch7-mismatch-overlays-and-readings.md
  - tools/character-capabilities/generate-trad-batch7-overlays.mjs
  - public/character-capabilities/v1/manifest.json
  - public/character-capabilities/v1/characters/
  - src/web/character-readings-fallback.json
  - docs/reviews/20261201-trad-batch7-source-check.md
  - docs/验收记录/character-capabilities-baseline-20261124.json.gz
  - docs/验收记录/character-capabilities-baseline-20261124-summary.json
  - docs/验收记录/trad-stroke-review-queue.json
  - test/character-overlays.test.js
  - test/character-readings.test.js
  - test/trad-queue.test.js
  - test/character-package.test.js
  - docs/handoffs/20261201-claude-T-0019.md
---

## 目标

为繁体优先队列最后 24 个与 `cnchar-trad` 笔数不一致或候选为空的字（`為 過 務 權 萬 觀 臺 華 歷 護 蘇 蘭 驚 藥 歡 獲 養 藝 塊 夢 舊 葉 諾 莊`）补齐稀疏笔画名称覆盖层；对其中原读音为 `unresolved` 的字补齐普通话／国语多音候选。全部维持 `provisional`，不宣称教学审核。

## 范围与不做

- 以 `public/characters/2.0.1/<char>.json` 的实际 `strokes.length` 和逐笔 `medians` 为对齐依据；不得把不同笔数的 `cnchar-trad` 候选机械补空或错位复用。
- 可重放生成脚本固定每字最终名称、原始候选、部件拆解及笔数差异说明，校验字形哈希、名称数量和 v1/v2 笔画音频可解析性。
- manifest 与读音目录升至 `1.8.0`；保留既有 279 字和 `glyph.resourceSetSha256`，总计 303 字。
- 仅补齐本批原 `unresolved` 的 19 字读音，保留多音候选，不改写本批已有读音。
- 重生成基线、summary 与队列，要求 310 字优先表 `queued: 0`、`missingStrokeSlots: 0`；新增真实运行时消费、读音、出队和 304 文件包回归。
- 不修改 `public/characters/`，不修改、暂存或回滚任务开始前已有未提交内容；本轮 `--no-git-commit`，不创建提交。

## 验收标准

- [x] manifest 为 `1.8.0`，总计 303 字；本批 24 字全部 `complete`，398 个名称及 meta 等长、非空且全部 `provisional`。
- [x] 来源核验文档记录每字与 `cnchar-trad` 的笔数差异、部件拆解、最终名称及逐笔 medians 对齐证据。
- [x] 本批原 19 字 `unresolved` 读音均补齐，读音目录为 `1.8.0`，schemaVersion 保持 1，全部仍为 `provisional`。
- [x] 基线门禁为 0 变更 / 0 回退 / 0 已批准；优先队列为 `queued: 0`、`missingStrokeSlots: 0`。
- [x] 专项测试、能力层、打包、音频、资源、构建、文档、语法及 whitespace 检查均实际运行并记录真实结果。

## 独立评审结论（2026-12-02）

- Reviewer：Antigravity（独立评审，非 Claude Code）
- 结论：**通过（0 Blocker / 0 Major / 0 Minor）**
- 核验：宿主实测 `check-baseline.mjs`（0 变更 / 0 回退，笔画 `5867/1245/2462`，读音 `7732/1842`）、`check-overlays.mjs`（v1.8.0 303 字 complete）、`check-readings.mjs`（v1.8.0 919 条）、`trad-stroke-review-queue.json`（`queued: 0, missingStrokeSlots: 0`）及 62/62 专项单测全绿（`E1`）。
