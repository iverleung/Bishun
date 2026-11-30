---
id: T-0012
title: 繁体优先队列 Top 20 笔画覆盖层
status: done
owner: "Claude Code"
reviewer: "Antigravity（独立评审，非 Claude Code）"
depends: [T-0008, T-0009, T-0010, T-0011]
scope:
  - docs/tasks/T-0012-trad-top20-overlays.md
  - public/character-capabilities/v1/manifest.json
  - public/character-capabilities/v1/characters/
  - docs/reviews/20261201-trad-top20-source-check.md
  - docs/验收记录/character-capabilities-baseline-20261124.json.gz
  - docs/验收记录/character-capabilities-baseline-20261124-summary.json
  - docs/验收记录/trad-stroke-review-queue.json
  - test/character-overlays.test.js
  - test/character-package.test.js
  - test/trad-queue.test.js
  - tools/character-capabilities/generate-trad-overlays.mjs
  - docs/handoffs/20261201-claude-T-0012.md
---

## 目标

为 `trad-stroke-review-queue.json` 优先队列 Top 20（`愛 語 書 門 馬 魚 車 東 飛 雲 電 龍 龜 鬱 簡 筆 鳥 長 風 國`）
补齐稀疏覆盖层。以 `cnchar-trad@3.2.6` 的逐位名称为候选，以
`public/characters/2.0.1/<char>.json` 的实际 `strokes.length` 与 `medians` 顺序、起点、折点和终点走向为对齐依据；
全部维持 `provisional`，不宣称教学审核。

## 范围与不做

- 覆盖层清单升至 `1.2.0`，保留现有 3 字及 `glyph.resourceSetSha256`；新增 Top 20 逐字文件并声明所用数据集。
- 12 个无 `|` 候选字逐一核对；7 个含 `|` 候选字按字形裁定；`龜` 以当前 18 笔字形为准，记录与 16 位字典候选的差异。
- 每个名称必须在现有 v1/v2 笔画音频目录中可解析；逐字文件绑定当前 `glyphSha256`、`strokeCount` 与数据集。
- 重生成基线、summary 与繁体待复核队列，并新增真实 `CharacterStore.load()` 消费回归。
- 不修改 `public/characters/`；不改读音、运行时和其他产品代码；不修改、暂存或回滚既有未提交内容。
- 本轮 `--no-git-commit`，不创建提交。

## 验收标准

- [x] manifest 为 `1.2.0`，总计 23 字；Top 20 全部 `complete`，名称及 meta 等长、非空且全部 `provisional`。
- [x] 来源核验文档记录每字版本、笔画数、逐位核对结论、全部歧义裁定及 `龜` 18 位对齐依据。
- [x] 新增测试覆盖 20 字的字形哈希、笔画数、完整名称、复核状态、音频目录可解析性及 `CharacterStore.load()`。
- [x] 重生成队列后 Top 20 均移除且不再为 `unresolved`；基线门禁为 0 变更 / 0 回退 / 0 已批准。
- [x] 用户声明的能力层、音频、资源、测试、构建、文档与 whitespace 检查全部实际运行并记录结果。

## 验证命令

```bash
npm run capabilities:baseline
npm run capabilities:queue
npm run capabilities:check
npm run capabilities:overlays:check
npm run capabilities:readings:check
node tools/build.mjs --app
npm run capabilities:package:check
npm run audio:strokes:check
npm run resources:check
npm test
npm run build
npm run docs:check
node --check test/character-overlays.test.js
git diff --check
```

## 独立评审结论（2026-12-01）

- Reviewer：Antigravity（独立评审，非 Claude Code）
- 结论：**通过（0 Blocker / 0 Major / 0 Minor）**
- 核验：已核查 `docs/reviews/20261201-trad-top20-source-check.md` 中 9 处 `|` 歧义裁定、`門`/`簡`/`飛` 与 `medians` 的显式差异修正及 `龜` 18 画派生记录；宿主实测 `check-baseline.mjs`（0 变更 / 0 回退）、`check-overlays.mjs`（v1.2.0 23 字 complete）、`check-readings.mjs`、`check-package.mjs`（`dist-app` 24 文件一致）及 32/32 专项单测全绿（`E1`）。

## 相关文档

- `docs/tasks/T-0008-character-capability-phase2.md`
- `docs/tasks/T-0010-trad-queue-and-readings.md`
- `docs/tasks/T-0011-character-capability-phase4-package-and-fixtures.md`
- `docs/reviews/20261125-character-capability-target-source-check.md`
- `docs/templates/handoff.md`
