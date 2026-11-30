---
id: T-0010
title: 阶段 B：读音 fallback 多候选升级与繁体待复核候选队列
status: done
owner: "Claude Code"
reviewer: "Antigravity（独立评审，非 Claude Code）"
depends: [T-0008, T-0009]
scope:
  - docs/tasks/T-0010-trad-queue-and-readings.md
  - src/web/character-readings-fallback.json
  - src/web/character-info.js
  - tools/character-capabilities/check-readings.mjs
  - tools/character-capabilities/lib.mjs
  - tools/character-capabilities/check-overlays.mjs
  - tools/character-capabilities/build-trad-queue.mjs
  - public/character-capabilities/v1/manifest.json
  - test/character-overlays.test.js
  - test/character-readings.test.js
  - test/preview.test.js
  - test/trad-queue.test.js
  - package.json
  - docs/验收记录/trad-stroke-review-queue.json
  - docs/验收记录/character-capabilities-baseline-20261124.json.gz
  - docs/验收记录/character-capabilities-baseline-20261124-summary.json
  - docs/handoffs/20261201-claude-T-0010.md
---

## 目标

按 `docs/reviews/20261124-character-capability-plan.md` 与
`tmp/traditional-chinese-optimization-plan.md` 阶段 B，升级读音 fallback 的完整多候选契约，
并把内置常用繁体优先表中仍缺笔画名称的字符输出为显式待复核队列。

## 范围与不做

- fallback 保持 `schemaVersion: 1`、`review: provisional`，目录版本升级为 `1.2.0`；条目值支持 `string | string[]`，
  `entrySources` 支持字符串或与原条目等长的来源数组。
- 保留原有 697 个字符，修正 `鳥`、`長`、`風`，补充高频繁体读音并记录 `moe-2021` 等白名单来源。
- 运行时归一化数组、校验拼音和来源、按首次出现顺序去重；非法数据不进入候选。
- 队列只读取基线，输出 Unicode、字形笔画数、名称/读音可用状态和零基缺失索引，供人工与 `medians` 逐索引对齐复核。
- 不新增依赖，不自动继承简体笔画名，不生成新的字级覆盖层。
- 公开覆盖层仅允许将 `manifest.json` 的字形集绑定从整包 `manifestSha256` 改为稳定的 `resourceSetSha256`；
  不修改任何逐字覆盖层，不修改 `public/characters/`。
- 不修改、暂存或回滚工作区其他未提交改动；本轮 `--no-git-commit`，不创建提交。

## 验收标准

- [x] `鳥 = niǎo/diǎo`、`長 = cháng/zhǎng`、`風 = fēng/fěng/fèng`，顺序稳定且逐项来源可追溯。
- [x] 补充 `愛/語/書/門/馬/魚/車/東/飛/雲/電/龍/龜/鬱/簡/筆` 等高频字，原有条目无未批准回退。
- [x] 字符串与数组均归一化；重复候选稳定去重；空数组、非字符串、非法拼音、错位或白名单外来源均被拒绝。
- [x] `npm run capabilities:queue` 生成只读候选队列，完整名称字符不入队，`partial/unresolved` 的缺失索引准确。
- [x] 基线与 summary 已重生成；`capabilities:check` 为 0 变更、0 未批准回退。
- [x] 覆盖层绑定使用 `resourceSetSha256`；`gzipBytes` 变化不影响校验，绑定缺失或资源集变化 fail-closed。
- [x] 全部声明验证通过，包括 `resources:prepare` 后的完整 `npm run build`。

## 实际验证摘要（2026-12-01）

- 读音目录：v1.2.0，713 条，全部 `provisional`；读音检查通过。
- 基线：9574 字，读音 resolved/unresolved = 7526/2048；最终门禁为 **0 变更 / 0 回退 / 0 已批准**。
- 队列：内置去重优先表 310 字，入队 300 字（298 unresolved / 2 partial），4218 个缺名位置。
- 覆盖层回归：15/15 通过，包括 gzip 漂移与资源集不一致用例。
- `npm run build`：通过；`resources:prepare` 后基线、覆盖层和读音门禁仍全部通过，Vite 71 个模块构建成功。
- `npm test`：**197/197 通过，0 失败**。
- `resources:check`、`docs:check`、改动 JS 的 `node --check` 与 `git diff --check` 均通过。

## 验证命令

```bash
npm run capabilities:readings:check
npm run capabilities:overlays:check
npm run capabilities:queue
npm run capabilities:baseline
npm run capabilities:check
npm test
npm run resources:check
npm run build
npm run docs:check
node --check src/web/character-info.js
node --check tools/character-capabilities/check-readings.mjs
node --check tools/character-capabilities/lib.mjs
node --check tools/character-capabilities/check-overlays.mjs
node --check tools/character-capabilities/build-trad-queue.mjs
node --check test/character-overlays.test.js
node --check test/character-readings.test.js
node --check test/trad-queue.test.js
git diff --check
```

## 独立评审结论（2026-12-01）

- Reviewer：Antigravity（独立评审，非 Claude Code）
- 结论：**通过（0 Blocker / 0 Major / 0 Minor）**
- 核验：`src/web/character-info.js` 数组归一化与 fail-closed、`check-readings.mjs` 逐候选来源白名单、`check-overlays.mjs` 可移植 `resourceSetSha256` 绑定均符合契约；宿主复跑 `check-baseline.mjs`（0 变更 / 0 回退）、`check-overlays.mjs`、`check-readings.mjs` 及 74/74 专项单测全绿（`E1`）。

## 相关文档

- `docs/reviews/20261124-character-capability-plan.md`
- `tmp/traditional-chinese-optimization-plan.md`（阶段 B）
- `docs/templates/handoff.md`
