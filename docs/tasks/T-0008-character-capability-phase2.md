---
id: T-0008
title: 字符能力层阶段 2：数据补齐与覆盖层试点
status: in-review
owner: "Doubao/doubao"
reviewer: "Claude Code（独立只读评审，非 Owner）"
depends: [T-0007]
scope:
  - public/character-capabilities/
  - tools/character-capabilities/
  - package.json
  - src/web/character-info.js
  - src/web/character-readings-fallback.json
  - docs/reviews/20261125-character-capability-target-source-check.md
  - docs/reviews/20261125-character-capability-phase2-claude-review.md
  - test/preview.test.js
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

`學` / `體` 的 16/23 笔名称必须来自可引用、可授权、可版本化的来源。

- `學`：`cnchar-trad@3.2.6`（MIT）逐位候选；索引 12/13 的 `横撇|横钩` 按字形 medians 择定 `横钩`。
- `體`：`cnchar-trad` 只有 22 画大陆标准，不能对齐当前 23 画台湾标准字形；改用 10 画骨 + 13 画豊的部件标准名称逐位对齐 medians，保持 `provisional`。
- 读音取教育部《重编国语辞典修订本》2021：`學=xué`、`體=tǐ`。
- 公开网页只用于事实核对，不批量搬运笔顺动画或教材文字。

## 目标清单

| 目标字 | 笔画名 | 读音 | 音频 | 状态 |
|---|---|---|---|---|
| 膽 | 17/17，逐位 `provisional`，索引 5 为 `横撇` | `dǎn`，provisional | 17 笔 + 读音，`pending-listening` | 试点 |
| 學 | 16/16，provisional | `xué`，单值 provisional | 读音 + 16/16 笔 | 已补齐，待评审 |
| 體 | 23/23，provisional | `tǐ`，单值 provisional | 读音 + 23/23 笔 | 已补齐，待评审 |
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
- `學` / `體` 写入前必须记录来源、版本、授权与逐位复核引用，保持 `provisional`，不得声称 `verified`。
- 695 条 fallback 读音迁移为 `canonical-example` / `provisional`，值不变；本轮另加 2 条 `moe-2021` 读音并记录逐字来源。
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
- `npm run docs:check`：108 份 Markdown 本地相对链接可解析，`git diff --check` 通过。

### 目标字补齐（2026-11-25 晚）

- 覆盖层升至 v1.1.0：3 字（`膽` / `學` / `體`）、3 个数据集。
- `學`：16/16，`cnchar-trad-order`，索引 12/13 为 `横钩`；字形哈希 `ab2653b570880be03085a81bb599d9ee47b34d75821474c900bb93f7f5afd60a`。
- `體`：23/23，`tw-moe-23stroke-derived`，按 10 画骨 + 13 画豊逐位对齐；字形哈希 `46a486c2d922bf9f417573b5d9b5b8a54f8fc85005b925e313851d416395ecb1`。
- 读音兜底 v1.1.0：697 条，新增 `學=xué`、`體=tǐ`，逐字来源 `moe-2021`。
- 基线重生成：complete 5567 / partial 1247 / unresolved 2760；readings resolved 7510 / unresolved 2064；digest `1c7313cc5f52f9d84f6064e352b873d55f223e3923da522d5b2268b144cb1f4a`。
- `npm test` 172/172，`npm run build` 通过，`npm run docs:check` 108 份通过，`capabilities:check` 0 变更 / 0 回退。
- 数据源核验与授权边界见 `docs/reviews/20261125-character-capability-target-source-check.md`。
- 未完成：阶段 2 目标字已补齐，待独立 Reviewer 逐位核对 `學` / `體` 的 provisional 名称与音频；本轮新增改动未提交。

## 相关文档

- `docs/reviews/20261124-character-capability-plan.md`
- `docs/reviews/20261124-character-capability-phase1-claude-review.md`
- `docs/tasks/T-0007-character-capability-phase1.md`
- `docs/reviews/20261125-character-capability-target-source-check.md`
- `docs/reviews/20261125-character-capability-phase2-claude-review.md`
