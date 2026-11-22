# Bishun 协作规范接入记录

日期：2026-11-19。任务：T-0000；后续验证 Pilot：T-0001。用户明确要求本轮不提交，所有接入文件保持未提交状态。

> 提交后注记（2026-11-23）：接入内容其后已提交为 `160e06c`。上文“未提交”描述的是 2026-11-19 接入时点状态；实际提交的授权时点以用户会话记录为准。

## 来源与范围

- E2：已阅读 `/Users/iver/Developer/Garage/AgentTemplate/README.md` 的“已有项目接入协议”、安装脚本、核心 AGENTS、完整规范及五种工作流模板。
- E1：接入前 `git status --short --branch` 仅显示 main 相对远端的提交差异，工作区无文件修改。
- 注入根 AGENTS、Claude／Gemini／Copilot 入口、完整规范，以及 product／tasks／issues／handoffs／reviews／adr／templates 目录。
- 未新增应用依赖、远端服务、定时任务或遥测，未修改应用代码、密钥和部署配置。

## 保护现有规则与文档

- E1：模板脚本第 73 行会直接覆盖目标 AGENTS，因此先归档至 [AGENTS.pre-collaboration-20261119.md](archive/AGENTS.pre-collaboration-20261119.md)，再执行注入并合并。
- 原文件 SHA-256：`31bf3956532ace00a5b0aa20e2802a837a44047dc925c73a17838fa16cb39b14`。
- 新 AGENTS 保留 `.env*` 与其他秘密文件的禁止检查规则、正常应用加载边界、播放取消、教学内容核验、移动 UI、验证和提交授权规则。
- E2：现有 docs 是普通 Markdown，不是文档站源码；未移动旧文件、未破坏现有链接，也未因日期较早而自动归档。
- 现有规划、K12 探索和 App 方案仍按原状态作为背景，不将未批准内容改标 `status: approved`。只有 docs/product 中经人类明确批准的内容才能作为实现需求。
- 当前用户“不提交”的指令优先于模板的认领提交、基线提交及 push 建议；T-0000 保持 in-review，T-0001 仅为 todo。

## 工具链

- E2：项目使用 npm／Node ES modules 与 Vite，构建 `npm run build`，完整测试 `npm test`，资源检查 `npm run resources:check`。
- 无独立 lint／TypeScript 配置；按变更执行 `node --check <file>` 和 `git diff --check`。
- 本轮为协作配置与文档变更，按原项目规则不重复无关构建或音频／浏览器测试。

## 模板版本快照（SHA-256）

- `README.md`: `e878893ad6375ec87a51d51f2dfa1f6c1aa625b890970ad4d9eeb465a2f60187`
- `AGENTS.md`: `67a465f6c9bf643f024787ac0d9e768a80e1e1f5566bfe3338670b11c6fb995d`
- `docs/COLLABORATION_SPEC.md`: `7e7c6af6ffcb7444d200f26efa0ba3745da79fcfcbac5e64806047580c103509`
- `setup-agent-collab.sh`: `98902030d796538139ac9f4e369dfd5d644a0afe75ccd7aa254a632253fc6129`

E1：复制的 task／issue 模板仅移除占位行尾随空格，保留字段与语义；上述源哈希不代表这些格式化后的文件与源逐字节相同。
