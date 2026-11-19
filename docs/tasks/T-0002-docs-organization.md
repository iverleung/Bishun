---
id: T-0002
title: 分类整理 docs 并归档明确的历史资料
status: done
owner: "Claude Code/ark-code-latest"
reviewer: "Doubao/doubao"
depends: [T-0000]
scope:
  - README.md
  - docs/README.md
  - docs/archive/
  - docs/Web重构计划.md
  - docs/Web下一阶段工作计划.md
  - docs/Web单字基础信息.md
  - docs/Web稳定性验证.md
  - docs/小学教材一年级上下册.md
  - docs/笔画录音试听清单.md
  - docs/product/
  - docs/tasks/T-0002-docs-organization.md
  - docs/handoffs/
  - tools/check-doc-links.mjs
  - package.json
---

## 目标

在不破坏运行时、测试快照和现有链接的前提下，建立文档索引，归档明确的原型、已移除功能和 v1 试听资料，区分当前规范与历史证据。

## 验收标准（可被机器或人客观判断）

- [x] docs/README.md 区分当前规范、待批准方案、实现记录、数据证据和历史档案。
- [x] 仅移动明确的历史 Markdown；运行时和测试 JSON 路径不变。
- [x] 更新全部受影响入站链接，自动检查无失效本地链接。
- [x] 混合型计划标明当前与历史边界，不把旧方案标为 approved。
- [x] 文档检查通过并记录提交与交接。

## 验证命令

```bash
npm run docs:check
# 检查全仓库 Markdown 相对链接及 Git whitespace。
# JSON 引用路径不变，因此不重复无关应用构建。
```

## 环境与批准

用户已明确授权按建议执行文档整理；仅本地文档，不访问外部服务，不读取秘密文件。

## 相关决策 / 文档

- [协作规范](../COLLABORATION_SPEC.md)
- [接入记录](../COLLABORATION_ADOPTION.md)
- [独立评审](../reviews/T-0002-doubao.md)

## 作者回应与跟踪

1. **major／v1 分类错误：已修复。**将 `笔画录音试听清单.md` 移入 `docs/archive/audio-v1/`，同步更新根 README、稳定性记录和索引，明确旧确认不得继承到 v2。
2. **minor／scope 漏项：已修复。**承认原 scope 漏列三处实际改动；现已补全，并纳入本次复核新增的链接检查脚本和 package.json。原改动均属于 AC#3 的入站链接修复或 AC#1 的批准边界说明。
3. **minor／索引漏项：已修复。**补入一年级上下册、读音缺口与婆饼修复、拼音音节合成清单，并标明旧覆盖记录以当前 v2 快照为准。
4. **minor／验证不可复跑：已修复。**新增 `tools/check-doc-links.mjs` 和 `npm run docs:check`，统一检查全仓库 Markdown 及 whitespace。
5. **nit／计数口径：已修复。**交接改为全仓库 70 份 Markdown，不再把 docs 子集计数表述为全库结果。

当前继续保持 `in-review`，由 Reviewer 决定是否改为 `done`。

**Reviewer 复核（2026-11-19，Doubao/doubao）：通过。**在 `61a4237` 上复跑 `npm run docs:check`（70 份／0 断链）、核对全部引用点与 scope 覆盖，五项意见均已实质修复；另记两项不阻塞 nit（`docs:check` 计入 `.venv`、scope 残留旧路径），见[评审报告](../reviews/T-0002-doubao.md)。
