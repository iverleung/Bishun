---
id: T-0022
title: App 单字读音点播改为编译期可选并默认关闭
status: in-review
owner: "Doubao/doubao"
reviewer: "待独立会话复核"
depends: []
scope:
  - tools/build.mjs
  - vite.config.js
  - src/data/reading-audio.js
  - src/web/app.js
  - tools/app-audio/catalog.mjs
  - tools/app-audio/prepare.mjs
  - tools/app-audio/check-package.mjs
  - test/app-audio-package.test.js
  - package.json
  - README.md
  - docs/product/capacitor-app.md
  - docs/adr/ADR-0003-optional-app-reading-audio.md
  - docs/tasks/T-0022-optional-app-reading-audio.md
  - docs/handoffs/20261203-doubao-T-0022.md
---

## 目标

用户要求把 App 的“单字读音点播”改为编译期可选功能，默认不打开；关闭时不把拼音读音音频打包进 App。Web 行为保持不变。

## 范围与不做

- 新增编译期开关 `VITE_APP_READING_AUDIO`（`0`／`1`）：Web 默认 `1`，App（`--app`）默认 `0`。
- 关闭时构建期裁掉读音目录与读音播放入口；拼音仍显示文字，但不渲染可点击按钮。
- 关闭时 `prepare` 只加密 31 条笔画音频；包门禁按同一开关核对，发现读音密文即失败。
- 开启时保持 ADR-0002 的 1,507 条原生加密音频行为。
- 不修改原生插件协议、不改变 Web 读音播放、不涉及录音页与教材功能；不提交 Git。

## 验收标准

- [x] 默认 `npm run app:build` 产物无读音 ID，密文仅 31 条，包门禁通过。
- [x] `VITE_APP_READING_AUDIO=1` 构建与门禁仍按 1,507 条通过。
- [x] Web 构建仍包含读音资源；`npm test` 全量通过。
- [ ] 独立会话复核 diff 与包体证据（待办）。

## 备注

- 原生插件仍以文件存在性校验 ID；关闭版本请求读音会明确失败，不回落明文。
