# Bishun — Agent 协作规则（所有 Harness 必读）

项目：Bishun 汉字笔顺与拼音工具工作区。
完整规范：docs/COLLABORATION_SPEC.md。**本文件与规范冲突时，以本文件为准。**

## 优先级与开工前阅读

- 决策：用户明确指令 > 安全 > 本文件 > 全局 ~/AGENTS.md > 既有约定 > 通用最佳实践。
- 取舍：正确性 > 安全 > 简洁 > 可维护性 > 性能。
- 先读 README、对应 docs/tasks/T-xxxx.md、docs/issues/、最近的 docs/handoffs/ 及相关 docs/adr/。
- 产品需求仅以 docs/product/ 中标记 `status: approved` 的文档为准。既有 docs 根目录及 archive 中的规划、探索和历史记录只作背景，未获批准不得当作既定需求或当前行为。
- Web 范围参考 docs/Web重构计划.md；docs/K12产品设计与Web重构规划.md 和 docs/App封装方案.md 仍是方案而非实现 backlog。

## 目录归属（重写期）

- `web/` 是 Web 应用（`src/`、`public/`、`test/`、`tools/`、`vite.config.js`，产物 `web/dist`、`web/dist-app`）；根命令委托到该 workspace，不要从根直接拼 `src/`、`tools/` 路径。
- `capacitor/` 是旧 Capacitor 壳（`ios/`、`android/`、`capacitor.config.json`），只服务现有 Web 打包；`npx cap sync`／`npx cap open ios|android`（或 `npm run app:sync`／`app:ios`／`app:android`）默认只操作这里。
- `data/` 是源数据（`resources/`、`refs/`、`tts/`、`pinyin-record/`）；`archive/` 是归档。逻辑来源 ID 仍是 `refs/<文件名>`，与物理位置无关。
- Flutter 重写固定在 `app/`，平台工程为 `app/ios`、`app/android`；Flutter 构建、`flutter clean`、Dart 测试都只在 `app/` 内执行。
- 两侧构建必须显式指定工程与缓存路径（Xcode 按实际工程选 `-project` 或 `-workspace`，配 `-scheme`／`-derivedDataPath`；Gradle 用 `-p`），`tmp/` 前缀分开，避免清理或写回错目录。
- 迁移期同一 App ID **且签名/Team 兼容**时才会覆盖升级，不能并排安装两版；签名不一致会导致更新失败，卸载又会清掉沙盒数据。不要为新工程生成新的发布签名，也不要把 `applicationId` 与 Android `namespace` 混改。

## 流程与评审

- 先检查当前源码、Git 状态和任务 scope，优先最小正确修改，保留用户改动，避免无关重构和依赖。
- 按任务卡认领 Owner 后再实施；缺陷或协议故障使用 docs/issues/ISS-xxxx 建档。默认同一时间只有一个 Agent 写仓库。
- 并行写须经用户明确同意且 scope 完全不相交；不得 checkout/switch/stash/reset/clean/rebase/merge，不得删除 .git/index.lock。
- Reviewer 必须不同于 Owner 并亲自填写 reviewer。架构、核心契约和安全变更须先由不同 Harness 或全新独立会话评审，再提交。
- 会话结束前按 docs/templates/handoff.md 写交接，列出未提交文件、验证证据和遗留进程。

## Git

- 仅在用户或仓库当前规则授权时提交到 main／当前授权分支；用户明确“不要提交”时不得提交或创建认领提交。发布、push、改写历史及破坏性操作须另行授权。
- 每个完成的授权变更须先验证；只 `git add <明确路径>`，禁止 `git add -A`、`git add .`、`git commit -a`。提交前检查 status 和 staged diff。
- 遵循 Conventional Commits，末尾附 `Task: T-xxxx`、相关 `Issue: ISS-xxxx`（如有）及 `Agent: <harness>/<model>`；保留 Harness 要求的 Co-authored-by。
- 需要独立署名时仅通过 `GIT_AUTHOR_NAME`／`GIT_AUTHOR_EMAIL` 覆盖 Author，邮箱为 `<harness-slug>@agents.bishun.invalid`，不改变本机 Committer 或全局配置。

## 密钥与安全红线

- 不得打开、打印、搜索或间接提取任何目录中的 `.env`、`.env.*`、`*.env` 内容；广域搜索必须排除，永不暂存或提交。应用、构建和测试可按正常用途加载，但不得把值输出到日志或 Agent 上下文。
- 不得读取 `credentials.env`、`*.pem`、`*.key`、SSH 私钥或云凭据。仅凭项目 doctor/health 命令检查状态，且不得暴露秘密值。
- 真实凭据的外网计费请求、不可逆命令、生产写操作和修改用户主目录核心配置，必须逐次获得用户明确同意。
- 开发测试使用合成数据或既有授权 fixture；不得静默下载数据掩盖缺失。临时文件和测试进程须清理，秘密不得进入历史。

## 实现约定

- 使用 ES modules、camelCase、PascalCase classes、async/await 和显式清理；复用现有引擎与数据，核验当前 HanziWriter 版本选项。
- 输入、字符数据、播放状态和视图保持分离；播放共用取消规则，过期回调不得修改新会话，清除引用前取消动画、音频、计时器和 pending work。
- 笔画路径、数量、顺序和名称须验证，歧义或默认名称不得宣称已教学审核。
- 保持中文 UI 与 `lang="zh-CN"`，提供标签、键盘操作、可见焦点和可访问状态；CSS 使用 kebab-case、mobile-first、Grid/Flexbox 和 scoped rules，避免新增 `!important`。
- 保留有用诊断，不暴露用户内容或秘密。

## 事实与验证

- 技术断言标注证据：E1 已实测 / E2 官方文档或源码 / E3 推断 / E4 未验证；分歧用最小实验裁决，不投票。
- 检查 diff，运行任务卡声明的相关回归、语法检查及构建；不得依赖不可靠退出码或缺失 fixture 宣称成功。
- 播放修改须覆盖中断、快速输入、媒体／资源失败、后台恢复；相关 UI 须检查桌面和移动布局，并区分自动化与实际设备观察。
- 文档修改核验来源、链接、一致性和 whitespace，不做无关依赖安装或运行检查。
- 构建：`npm run build`；测试：`npm test`；专项资源检查：`npm run resources:check`。
- 无独立 lint／TypeScript 配置；按变更运行相关 `node --check <file>` 与 `git diff --check`。
