---
id: T-0001
title: 验证 Bishun 构建、测试与资源基线
status: done
owner: "Doubao/doubao"
reviewer: "Claude Code/ark-code-latest"
depends: [T-0000]
scope:
  - docs/tasks/T-0001-setup-and-verify.md
  - docs/handoffs/
  - docs/reviews/
---

## 目标

在协作规范接入后，使用仓库既有命令重新确认构建、完整回归和资源校验基线，不引用历史结果代替本轮实测。

## 验收标准（可被机器或人客观判断）

- [x] `npm test` 完整通过：130 / 130，0 失败（T-0004 新增 2 条回归后复跑）。
- [x] `npm run resources:check` 通过：9574 字，原始 32,244,361 bytes（ISS-0001 修复后跨 zlib 版本稳定）。
- [x] `npm run build` 通过（首次 9.41s；ISS-0001 修复后 7.55s），记录 >500 kB 分块警告与 68 MB 产物范围。
- [x] 交接记录包含命令、结果、未提交文件和遗留进程。

## 验证命令

```bash
npm test
npm run resources:check
npm run build
git diff --check
```

## 环境与批准

使用本地开发依赖和已提交 fixture；不读取秘密文件，不调用付费服务，不下载额外数据。执行实现修改需另行任务 scope。

## 相关决策 / 文档

- [T-0000 接入任务](T-0000-agent-collaboration.md)
- [本轮交接](../handoffs/20261123-doubao-T-0001.md)
- [项目规则](../../AGENTS.md)

## 备注

本卡是后续 Pilot；Doubao 于 2026-11-23 认领并完成基线验证，等待独立 Reviewer 复核。
