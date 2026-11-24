---
id: T-0008
title: 字符能力层阶段 2：数据补齐与覆盖层试点
status: in-progress
owner: "Doubao/doubao"
reviewer: "待独立 Reviewer（不得为 Doubao）"
depends: [T-0007]
scope:
  - public/character-capabilities/
  - tools/character-capabilities/
  - package.json
  - src/web/character-info.js
  - src/web/character-readings-fallback.json
  - test/character-capability.test.js
  - test/character-overlays.test.js
  - test/character-readings.test.js
  - docs/验收记录/character-capabilities-baseline-20261124.json.gz
  - docs/验收记录/character-capabilities-baseline-20261124-summary.json
  - docs/验收记录/character-capabilities-overlays-20261125.json
  - docs/tasks/T-0008-character-capability-phase2.md
---

## 目标

按 `docs/reviews/20261124-character-capability-plan.md` 第 6、8 节进入阶段 2：建立可审计的稀疏覆盖层，先完成「膽」试点，再按目标清单补齐 `學`、`體`，并保持 `亟` 的 `partial` 夹具。

阶段 2 只改数据与门禁，不改阶段 3/4 的 UI 与原生包检查。

## 前置 blocker

`學` / `體` 的 16/23 笔名称必须来自可引用、可授权、可版本化的数据集。

- 公开网页只能用于抽样对照，不能直接批量搬运。
- 在确认来源、授权、版本与原始候选前，不得写入 `學` / `體` 的笔画名。
- 数据源未确认时，先完成「膽」试点与 695 条读音迁移；`學` / `體` 保持 `unresolved` 并留在缺口清单。

## 目标清单

| 目标字 | 笔画名 | 读音 | 音频 | 状态 |
|---|---|---|---|---|
| 膽 | 17/17，逐位 `provisional`，索引 5 为 `横撇` | `dǎn`，provisional | 17 笔 + 读音，`pending-listening` | 试点 |
| 學 | 16/16，provisional | `xué`，单值 provisional | 读音 + 16 笔可解析 | 数据源确认后 |
| 體 | 23/23，provisional | `tǐ`，单值 provisional | 读音 + 23 笔可解析 | 数据源确认后 |
| 亟 | 8 位，2 位 null，`partial` | `qì` / `jí` 多候选 | 6 个已知笔音频；索引 0/5 无音频 | 保持夹具 |

目标集合之外的字符只进入缺口清单，不纳入完成量。

## 「膽」试点范围

- 新增 `public/character-capabilities/v1/manifest.json`，声明 dataset、版本、glyph 版本和逐字文件。
- 新增 `public/character-capabilities/v1/characters/81bd.json`，覆盖层字段严格按阶段 1 契约。
- `glyphSha256` 必须绑定当前字形 `0aaca059cd3b2ec0010d3f45fecbab2364162144ffd125513a5a928063e9228e`。
- 17 位名称全部 `provisional` / `source=legacy-correction`，不升级为 `verified`。
- 覆盖层不改变旧公开字段 `strokeNames` / `nameStatus` / `contentReviewed`。

## 验收标准

- `npm test` 全绿，新增覆盖层测试覆盖：manifest schema、glyph 哈希、笔画数、17 位名称、索引 5、非法哈希、未知字符。
- 覆盖层逐字 JSON 能通过 `buildCharacterCapability` / `snapshotStrokeOverlay`，运行时 `CharacterStore` 在注入该覆盖层后输出 17 位 `provisional`。
- `capabilities:check` 在迁移后只出现预期变更；不允许把 `unresolved` 或旧名称静默改成 `complete`。
- `學` / `體` 在数据源未确认前保持原状，不写占位名称。
- 695 条 fallback 读音迁移为 `canonical-example` / `provisional`，值不变，另开子任务或后续提交。
- 文档记录数据源、版本、授权、复核状态和遗留缺口。

## 验证记录（2026-11-25）

- 开工基线：T-0007 提交 `1fa1231`，`npm test` 165/165，`capabilities:check` 0 回退。
- 「膽」字形：17 笔，`glyphSha256=0aaca059cd3b2ec0010d3f45fecbab2364162144ffd125513a5a928063e9228e`。
- 覆盖层：「膽」试点已落盘，1 字、1 数据集，17 位全部 `provisional` / `legacy-correction`，索引 5 为 `横撇`。
- `npm run capabilities:overlays:check`：覆盖层 v1.0.0，1 字，1 数据集，校验通过。
- 基线接入：`buildBaseline()` 读取覆盖层，「膽」逐笔 `reviewId=T-0007-baseline`；重生成基线后 `npm run capabilities:check` 变更 0、回退 0。
- 新基线 digest：`3f06b8a1c2188da570f687ecebc5a68c3744d5676a70b2e2ef8557ba8435f7c3`。
- `npm test`：171/171 通过（新增 `test/character-overlays.test.js` 3 项、`test/character-readings.test.js` 3 项）。
- 读音迁移：695 条 fallback 值逐条与迁移前相同（变更 0、缺失 0、新增 0），目录改为 `canonical-example` / `provisional`，新增 `capabilities:readings:check`。
- `npm run build`：通过；`dist/character-capabilities/v1/` 已包含 manifest 与 `characters/81bd.json`。
- `npm run docs:check`：106 份 Markdown 本地相对链接可解析，`git diff --check` 通过。
- 未完成：`學` / `體` 仍等待数据源与授权确认；本轮阶段 2 改动未提交。

## 相关文档

- `docs/reviews/20261124-character-capability-plan.md`
- `docs/reviews/20261124-character-capability-phase1-claude-review.md`
- `docs/tasks/T-0007-character-capability-phase1.md`
