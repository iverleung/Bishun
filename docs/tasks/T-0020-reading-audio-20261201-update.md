---
id: T-0020
title: 导入 2026-12-01 导出中的 117 段变更拼音录音
status: done
owner: "Claude Code"
reviewer: ""
depends: []
scope:
  - docs/tasks/T-0020-reading-audio-20261201-update.md
  - tools/update-user-reading-audio-20261201.mjs
  - tools/check-user-audio.mjs
  - resources/reading-audio-v2-catalog.json
  - public/audio/readings/v2/
  - README.md
  - docs/用户自录音v2整合.md
  - docs/handoffs/20261201-claude-T-0020.md
  - test/reading.test.js
  - docs/读音资源覆盖检查-2026-11-11.json
---

## 目标

用户已抽样试听并明确选择“采用新导出中的全部 117 段变更”。将 `pinyin-record/bishun-pinyin-2026-12-01` 相对 2026-11-18 的 117 个不同原始文件处理并更新到拼音 v2，保留其余 1,368 段现有成品及其 ID。

## 范围与不做

- 沿用既有 ffmpeg 首尾静音裁剪、EBU R128 loudnorm、24 kHz 单声道 48 kbps MP3 参数和内容寻址 ID。
- 117 段包含旧版 17 个近静音排除项中重录的 8 段；只有平均音量高于 -55 dB 且解码、时长检查通过才纳入。
- 更新正式 catalog、公开 manifest、来源说明及当前覆盖统计；重新构建并同步原生加密音频。
- 全部新成品继续标记 `pending-listening`，不把抽样试听扩大为全量审核。
- 不修改笔画录音、原始导出或其他既有未提交内容；实施阶段未提交 Git，2026-12-02 用户另行授权整理提交并推送。

## 验收标准

- [x] 恰好 117 个读音更换内容，8 个原排除项纳入，未变资源 ID 保持不变。
- [x] 成品、双份 manifest、来源说明、SHA-256、时长及音量检查通过。
- [x] `audio:user:check`、读音覆盖、Node 回归、Web/App 构建和原生音频包检查通过。
- [x] 原生两平台加密资源与更新后的 catalog 一一对应。
