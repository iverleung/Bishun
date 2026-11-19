---
id: T-0002
title: 分类整理 docs 并归档明确的历史资料
status: in-review
owner: "Claude Code/ark-code-latest"
reviewer: "Doubao/doubao"
depends: [T-0000]
scope:
  - README.md
  - docs/README.md
  - docs/archive/
  - docs/Web重构计划.md
  - docs/Web下一阶段工作计划.md
  - docs/tasks/T-0002-docs-organization.md
  - docs/handoffs/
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
git diff --check
# 使用本地只读脚本检查 Markdown 相对链接、移动文件清单及 Git 变更范围。
# JSON 引用路径不变，因此不重复无关应用构建。
```

## 环境与批准

用户已明确授权按建议执行文档整理；仅本地文档，不访问外部服务，不读取秘密文件。

## 相关决策 / 文档

- [协作规范](../COLLABORATION_SPEC.md)
- [接入记录](../COLLABORATION_ADOPTION.md)
