# 通用多 Harness / 多 Agent 协作规范（COLLABORATION SPEC）

本规范是一套针对多 AI 编程助手（Claude Code、GitHub Copilot、Google Antigravity、豆包、Codex 等）在同一代码仓库内协作的标准框架。

---

## 0. 核心纲要

1. **人是唯一的决策者**：Agent 负责提出方案、工程实现、自验证、交叉评审与交接记录。没写入仓库文件的决定等于不存在。
2. **单一所有者与独立评审**：每个任务由且仅由一个 Agent 担任 Owner；**评审者（Reviewer）必须不同于作者**，严禁自产自评。
3. **仓库即共享记忆**：聊天窗口里的结论不可靠，上下文随时会被清空或跨工具切换，所有关键决策、进度与已知缺陷全部持久化在仓库文档中。
4. **单写者优先，严格限制并行**：同一时间默认仅一个 Agent 修改仓库。若必须并行写，任务作用域（scope）必须绝对互不重叠，且禁止任何影响全局工作区的 Git 操作。
5. **署名可追溯**：每个 Agent 提交时使用独立的 Git Author 标识（环境变量覆盖），保留实际的人类提交者（Committer），提交信息必须携带 Task 标识与 Agent 信息。
6. **断言标注证据等级**：所有关键技术结论标注 E1~E4。观点分歧由最小可复现实验裁决，不靠大模型打分或投票。
7. **安全红线**：真实密钥零泄漏、生产环境操作需逐次审批、只用合成测试夹具。

---

## 1. 角色与职责分工

| 角色 | 职责 | 核心产出 | 关键约束 |
|---|---|---|---|
| **Owner（实施者）** | 认领任务卡，编写代码与文档并自验证 | 代码/文档、自测记录、交接单 | 单一任务唯一 Owner；禁止自己评审自己的代码 |
| **Reviewer（评审者）** | 独立审查工作区 diff、实现与测试 | `docs/reviews/<task>-<reviewer>.md` | **必须不同于作者**；架构/核心契约/安全变更优先由不同 Harness 评审 |
| **Architect（架构）** | 拟定系统方案、接口契约与技术决策 | ADR、契约接口文件、架构文档 | 落地前至少经一位不同 Agent 或人类挑战 |
| **Verifier（验证）** | 在干净环境复现缺陷、运行全量回归测试 | 验证报告、自动化单测 | 不依赖开发者的手工临时环境或未提交缓存 |
| **Human（人类主管）** | 审核产品需求、裁决架构 ADR、授权危险操作 | 终极业务与架构决策 | 最终责任人 |

---

## 2. 仓库文档分层架构

避免不同 Agent 各自建立风格迥异的调研报告和日志，全库遵循统一的文档结构：

```
new-project/
├─ AGENTS.md                   # 跨 Harness 通用执行入口（精简版强制规则）
├─ CLAUDE.md / GEMINI.md       # 工具链软链/重定向入口，统一指向 AGENTS.md
├─ .github/copilot-instructions.md
└─ docs/
   ├─ product/                 # 产品需求（PRD、UI/UX，标明 status: approved 才可实现）
   ├─ adr/                     # 架构决策记录（技术为什么这样做，追加式历史）
   ├─ tasks/                   # 任务卡（T-xxxx，细粒度执行单元）
   ├─ issues/                  # 缺陷与故障库（ISS-xxxx，排查机理与防劣化回归）
   ├─ handoffs/                # 会话交接记录（每次对话结束前必写）
   ├─ reviews/                 # 评审记录（独立审查留痕）
   └─ templates/               # 标准模板文件
```

- **产品文档 (`docs/product/`)**：定义“用户需要什么”。只有标记 `status: approved` 的内容才属于确定需求。
- **架构决策 (`docs/adr/`)**：定义“技术上为何这样实现”。不可改写历史，如有推翻需新增 ADR。
- **缺陷库 (`docs/issues/`)**：遇到复杂 Bug、协议不兼容或联调故障时，建档记录根因分析与回归测试，避免沉没。

---

## 3. 任务与工作流状态机

```
Plan ─► Claim ─► Implement ─► Self-verify ─► Review ─► Commit ─► Handoff / Close
```

1. **认领 (Claim)**：在 `docs/tasks/T-xxxx.md` 中填入 `owner: "<harness>/<model>"`，将 `status` 设为 `claimed`，并**先提交这行元数据变更**，锁定所有权。
2. **实施 (Implement)**：严格在任务卡 `scope` 定义的目录路径内修改，不得越界“顺手修改”无关代码。
3. **自测验证 (Self-verify)**：运行任务卡中声明的验证命令，记录实际控制台输出。
4. **独立评审 (Review)**：
   - 核心契约、安全相关：**先评审 Diff，通过后才允许 Commit**。
   - 一般业务改动：可先 Commit，在状态标记为 `done` 之前完成 Review。
   - Reviewer 在任务卡中填写 `reviewer: "<harness>/<model>"` 并提交评审报告。
5. **提交 (Commit)**：遵循 Conventional Commits，显式暂存目标文件。
6. **交接 (Handoff)**：会话退出前编写 `docs/handoffs/<yyyymmdd>-<harness>-<task>.md`。

---

## 4. Git 规范与多 Agent 防冲突策略

### 4.1 核心防护规则
- **显式暂存**：绝对禁止 `git add -A`、`git add .`、`git commit -a`，必须显式 `git add <明确路径>`。
- **禁止破坏性命令**：禁止 Agent 执行 `checkout -f`、`reset --hard`、`push --force`、`rebase`、`stash`、`clean`。遇到错误采用 `git revert`。
- **避免共用锁竞争**：若出现 `.git/index.lock`，休眠重试，严禁直接删除该文件。

### 4.2 独立作者署名机制
为了在 `git log` 与 `git blame` 中清晰辨别不同 Agent/Harness 的改动来源，同时保留提交者（Committer）为本地真实开发者：

通过环境变量注入作者信息：
```bash
GIT_AUTHOR_NAME="<Harness>" \
GIT_AUTHOR_EMAIL="<harness-slug>@agents.<project-slug>.invalid" \
git commit -m "<type>(<scope>): <summary>

Task: T-xxxx
Agent: <harness>/<model>
Co-authored-by: <Harness原生标记>" -- <明确路径>
```

---

## 5. 事实与证据分级标准（E1 ~ E4）

严禁将大模型的猜测或幻觉当作技术事实写入文档：

| 证据级别 | 级别名称 | 标准与判定依据 | 典型案例 |
|---|---|---|---|
| **E1** | **已实测 (Verified)** | 在当前开发机上实际运行测试，有确切命令输出和日志 | 本地运行单元测试全部 pass |
| **E2** | **官方文档 / 源码 (Documented)** | 官方文档、开源库公开源码，需附链接与具体版本 | 引用某框架 3.2 版本的 API 规范 |
| **E3** | **逻辑推断 (Inferred)** | 由已知事实逻辑推导得出，未直接验证 | 基于该协议推断出某种边缘情况可能超时 |
| **E4** | **未验证 (Hypothesis)** | 猜测、听闻、未跑实验的直觉预判 | 猜测某第三方 API 存在每秒 100 次限频 |

**裁决准则**：当多个 Agent 或方案产生分歧时，**不进行投票，而是编写最小可复现实验（Spike）**，用 E1 等级的实测结果作为最终裁决依据。

---

## 6. 通用安全红线

1. **凭证隔离**：不得读取、打印或提交任何带有密钥或真实认证信息的配置文件。
2. **合成夹具先行**：开发与自测全量采用 Mock 数据和 Fixtures，严禁依赖真实生产环境资产。
3. **高危指令二次确认**：破坏性文件删除、生产环境写操作、非沙箱网络放行等，必须由人类给出明确指示方可执行。
