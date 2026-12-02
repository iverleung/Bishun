---
id: T-0021
title: 录音页支持粤语笔画任务
status: done
owner: "Claude Code"
reviewer: "Claude Code/ark-code-latest（独立会话）"
depends: []
scope:
  - record/index.html
  - src/recorder/
  - test/recorder.test.js
  - test/browser-recorder.mjs
  - docs/笔画录音与资源整合.md
  - README.md
  - docs/tasks/T-0021-cantonese-stroke-recorder.md
  - docs/handoffs/20261202-claude-T-0021.md
---

## 目标

用户选择自己录制 31 个粤语笔画名称。本阶段在录音页增加独立的“笔画·粤语”任务，保留普通话拼音与笔画任务及其既有数据；待用户录制、导出并确认后，再另行导入应用和提供播放语言切换。

## 范围与不做

- 粤语与普通话共用规范笔画 ID／中文名称，不猜测粤拼或新增笔画名称。
- 粤语使用独立 IndexedDB、位置存储键、复查状态和 ZIP 文件名；清单以 `kind: "strokes"`、`language: "yue"` 标识。
- 模式切换继续遵守取消录音、停止试听、技术检查隔离及后台释放麦克风规则。
- 不修改现有普通话数据库或导出格式，不生成／合成粤语录音，不在本阶段增加应用内粤语播放选项。
- 不触碰当前未提交的原生音频加固改动，不提交或推送 Git。

## 验收标准

- [x] 三种任务均可切换，粤语 31 项 ID 与普通话一致但存储、进度完全隔离。
- [x] 粤语 ZIP 文件名、manifest 和音频文件名可追溯到稳定 ID／名称。
- [x] Node 录音回归、真实浏览器录音流程、语法、构建及文档检查通过。

## 独立评审

- 2026-12-02，Claude Code/ark-code-latest 独立会话只读复核：无 blocker／major，可提交。
