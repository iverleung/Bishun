---
id: ISS-0005
title: README 的 App 可选功能段落在 efdff51 中先于其依赖提交
status: fixed
severity: minor
affected:
  - README.md
  - package.json
  - docs/adr/ADR-0003-optional-app-reading-audio.md
  - docs/adr/ADR-0004-optional-app-saved-library.md
introduced_in: efdff51
resolved_in: 920e289
regression_test: ""
---

## 现象 (Symptoms)

`efdff51`（T-0024 结构隔离）提交的 `README.md` 里包含 T-0022/T-0023 的成果说明：

- 「单字读音点播与生字本都是编译期可选功能…」段落与 `VITE_APP_READING_AUDIO`／`VITE_APP_SAVED_LIBRARY` 说明；
- `npm run app:build:readings`、`app:audio:check:readings`、`app:build:saved`、`app:build:full` 四条命令；
- `docs/adr/ADR-0003-optional-app-reading-audio.md` 链接。

但在同一提交快照内，`package.json` 只有 `app:build`／`app:audio:check`，`ADR-0003`／`ADR-0004` 也尚未入库。

## 影响 (Impact)

- 单独检出 `efdff51` 或 `3a0ef0b` 时，README 的四条命令不可执行，`ADR-0003` 为死链；`npm run docs:check` 会因此失败（工作区能过，是因为这些文件在磁盘上、只是未跟踪）。
- 仓库无 CI，因此不影响自动化；影响面是“从该 commit 起分支或做冷评审的人/Agent 被误导”。
- 不影响运行代码：这些功能在 `src/web/app.js` 等未提交改动里，本次提交未包含实现。

## 根因 (Root Cause)

T-0024 提交 `README.md` 时整文件暂存，把先前任务留在工作区、尚未提交的同一文件改动一并带入；依赖文件（`package.json` 脚本、两份 ADR）仍在工作区，未随之提交。

## 决策与处置 (Resolution)

**保留现状，不回收**（2026-12-04 用户确认）。理由：删除需替 T-0022/T-0023 提前撤回成果说明，后续还要原样补回，制造无意义历史噪音；实际成本仅是该快照 README 超前。

待 T-0022/T-0023 正式提交（含 `package.json` 脚本、ADR、实现与测试）后，本 issue 自动消解；提交时须核对 README 命令与 `package.json` 一致、ADR 链接可达，再关闭本 issue。

## 关闭核销（2026-12-05）

依赖已随 `920e289`（feat(app): make reading playback and saved library optional at build time）入库，逐项核对：

- `package.json`（根与 `web/` 两层）的 `app:build:readings`、`app:audio:check:readings`、`app:build:saved`、`app:build:full` 四条命令齐备，与 README 第 101–104 行一致。
- `docs/adr/ADR-0003-optional-app-reading-audio.md`、`docs/adr/ADR-0004-optional-app-saved-library.md` 均存在、链接可解析。
- 实现已入库：`web/src/data/reading-audio.js`、`web/src/web/saved-library.js`；`web/vite.config.js` 第 33–34 行读取 `VITE_APP_READING_AUDIO` / `VITE_APP_SAVED_LIBRARY`。
- `npm run docs:check` 通过（179 份 Markdown 的本地相对链接均可解析）。

仅剩「单独检出 `efdff51` / `3a0ef0b` 时该快照自相矛盾」这一历史事实，按原决定不改写历史。

## 备注

- 若之后确需“每个 commit 都能独立检出”，再对该快照做一次定向回退，不要改写历史。
- 独立评审原始记录：`docs/reviews/20261204-claude-T-0024-review.md`（B2）。
