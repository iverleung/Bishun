---
id: T-0000
title: 接入 AgentTemplate 并保留 Bishun 既有规则
status: done
owner: "Claude Code/ark-code-latest"
reviewer: "Doubao/doubao"
depends: []
scope:
  - AGENTS.md
  - CLAUDE.md
  - GEMINI.md
  - .github/copilot-instructions.md
  - docs/
---

## 目标

引入多 Harness 协作目录、模板和证据规则，同时保留项目已有的安全、实现、验证和提交约束。用户明确要求本轮不提交。

## 验收标准（可被机器或人客观判断）

- [x] 原 AGENTS 在覆盖前归档，业务和安全规则合入新入口。
- [x] Claude／Gemini／Copilot 入口统一指向 AGENTS。
- [x] 标准规范、五类模板及工作目录存在，不把旧规划标为 approved。
- [x] 无应用代码、依赖或秘密文件变更，无提交。
- [x] 由不同 Harness 或独立会话完成接入 diff 评审（[Doubao 评审](../reviews/T-0000-doubao-20261123.md)，结论通过）。

## 验证命令

```bash
git diff --check
bash -n /Users/iver/Developer/Garage/AgentTemplate/setup-agent-collab.sh
# 对比归档原规则与注入前 Git 版本，检查模板入口和文件范围。
```

## 环境与批准

仅本地文档和协作配置；无外部调用、依赖安装或真实凭据。用户明确禁止本轮提交。

## 相关决策 / 文档

- [接入记录](../COLLABORATION_ADOPTION.md)
- [原 AGENTS 归档](../archive/AGENTS.pre-collaboration-20261119.md)
