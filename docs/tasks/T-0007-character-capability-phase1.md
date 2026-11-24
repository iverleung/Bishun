---
id: T-0007
title: 落地字符能力层阶段 1：契约、基线、门禁
status: in-review
owner: "Doubao/doubao"
reviewer: "Claude Code（独立只读评审，非 Doubao）"
depends: []
scope:
  - src/data/character-capability.js
  - src/data/character-store.js
  - src/web/character-info.js
  - src/web/character-readings-fallback.json
  - src/engine/recognition/v3.js
  - src/engine/recognition/corrections.js
  - tools/character-capabilities/
  - test/character-capability.test.js
  - test/resources.test.js
  - test/names.test.js
  - test/reading.test.js
  - package.json
  - docs/验收记录/character-capabilities-baseline-20261124.json.gz
  - docs/验收记录/character-capabilities-baseline-20261124-summary.json
  - docs/reviews/20261124-character-capability-plan.md
  - docs/reviews/20261124-character-capability-plan-claude-review.md
  - docs/reviews/20261124-character-capability-phase1-claude-review.md
  - docs/tasks/T-0007-character-capability-phase1.md
---

## 目标

按 `docs/reviews/20261124-character-capability-plan.md` 阶段 1，先落地可执行的字段级契约、全量基线与 diff 门禁；不迁移数据、不改变现有显示结果。

## 开工前基线

T-0007 开工前，工作区已存在「膽」单字修复：`corrections.js` 的 17 笔名称、`character-readings-fallback.json` 的 `dǎn` 映射，以及 `v3.js` / `character-info.js` 的对应回退。该修复是阶段 1 的冻结基线，不属于阶段 1 新增行为；阶段 1 只在此基础上拆出 `rawStrokeNames()` / `characterReadingCandidates()` 并注入 `capability` 字段。评审 diff 时请把上述回退视为前置工作区状态。

## 验收标准

- [x] 纯函数实现笔画名逐索引真值表、读音候选与状态聚合，未知/非法输入 fail-closed。
- [x] 生成 9574 字逐字基线，记录逐笔、逐读音候选、来源与复核状态。
- [x] `capabilities:check` 能检测 `complete → partial/unresolved`、`partial → unresolved`、读音候选丢失、音频 ID 丢失和复核降级。
- [x] 现有 `v3.getStrokeNames`、`characterReadings` 行为不变；`CharacterStore` 新增 `capability` 字段但不改旧字段。
- [x] `npm test`、`npm run resources:check`、`npm run capabilities:check` 通过。

## 验证命令

```bash
npm test
npm run resources:check
npm run capabilities:check
```

## 验证记录（2026-11-24）

- `npm test`：165/165 通过。
- `npm run resources:check`：9574 字逐字 gzip 校验通过。
- `npm run capabilities:check`：无未批准回退；当前笔画 5565 complete / 1247 partial / 2762 unresolved，读音 7508 resolved / 2066 unresolved，名称行长度不符 4 字。
- 门禁负向验证：临时将基线中 `亟` 的 `strokeAvailability` 改为 `complete`，`capabilities:check` 以退出码 1 报“笔画名完整度回退”。
- 审批正向验证：用带 `baselineBeforeSha256` / `baselineAfterSha256` / `glyphManifestSha256` / `sourceVersions` 的审批文件批准同一条回退，门禁退出码 0；审批支持记录级 `strokeNameDetails[index=N]` 与字段级路径，按 `before/after` 精确匹配。
- 审批完整性：拒绝 `character` 整字路径；强制 `cnchar` / `readingAudio` / `strokeAudio` 三项数据源；记录级 `after` 通过记录 schema；逐字 `glyphSha256` 必须为 64 位十六进制并纳入 diff。`glyphSha256` / `strokeCount` 变化不可单独审批，必须重做基线并重新确认逐字复核，避免旧 `verified` 被沿用。
- 运行时覆盖层哈希：`CharacterStore` 在存在覆盖层时读取 `checksums.json`，强制当前字形哈希与覆盖层匹配；哈希缺失或不匹配抛 `GLYPH_HASH`，旧 `accepted` 复核不会继续生效。校验表不为覆盖层缓存，每次复核重新获取当前字形哈希。
- 覆盖层缓存复核：缓存记录保存覆盖层签名与字形哈希；覆盖层变更、变为旧哈希或被移除时重新构建，不返回旧 `verified`。缓存分支等待校验后重新读取覆盖层，不在 `await` 前捕获的快照上完成最终授权。
- 覆盖层边界：纯契约与运行时共用 `snapshotStrokeOverlay()`，只接受普通原型对象的自身数据属性；原型继承的 `glyphSha256`、访问器、`toJSON`、自定义数组原型及伪造的 `map` 遍历均不参与哈希与缓存签名。`buildCharacterCapability` 要求覆盖层必须携带匹配的 64 位字形哈希。
- 读音候选重复值先校验后去重，显式空 `audioReview`/`null`/空 `audioId` fail-closed。
- `check-baseline.mjs --print-hashes` 可输出当前审批所需的基线前后哈希、字形清单哈希与数据源版本。
- `npm run build`：构建通过（首轮因 `dist/audio/.DS_Store` 导致清理失败，删除 Finder 元数据后重跑通过）。
- `npm run docs:check`：104 份 Markdown 本地相对链接均可解析，`git diff --check` 通过。
- 独立评审：Claude Code 完成 8 轮只读评审，最终 0 Blocker / 0 Major / 0 Minor，结论“通过”，详见 `docs/reviews/20261124-character-capability-phase1-claude-review.md`。

## 环境与批准

- 纯本地 Node，无网络、无真机、无音频播放。
- 用户已批准按方案开始阶段 1；未授权提交、未授权发布/装机。

## 相关决策 / 文档

- `docs/reviews/20261124-character-capability-plan.md`
- `docs/reviews/20261124-character-capability-plan-claude-review.md`
- `docs/reviews/20261124-character-capability-phase1-claude-review.md`
- `docs/COLLABORATION_SPEC.md`

## 备注

阶段 1 只建立契约和门禁；`corrections.js` 与 695 条 fallback 暂不迁移，阶段 2 再逐个字符迁移。
