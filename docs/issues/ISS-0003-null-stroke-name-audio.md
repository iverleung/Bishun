---
id: ISS-0003
title: 膽等无笔画名称的字播放时报原生音频未收录 null
status: fixed
severity: minor
affected:
  - src/platform/audio/native-audio.js
  - src/playback/controller.js
  - test/native-audio.test.js
introduced_in: ""
resolved_in: ""
regression_test: test/native-audio.test.js
---

## 现象与复现 (Symptoms)

- 查询含「膽」的一组字，单字页显示「暂缺 17 笔」，播放第 17 笔时底部出现「第 17 笔：原生音频暂未收录“null”」。
- 笔画动画本身可播放，但每一笔都因名称为空而重复触发同一个音频警告。

## 根因分析 (Root Cause)

- 「胆」等简体字的笔画名称来自 `cnchar`，`cnchar` 的笔画名称表不覆盖「膽」等繁体字形，`getStrokeNames('膽')` 返回空数组。
- 记录层把缺失名称填为 `null`；`NativeAudio.prepare(name)` 直接把 `null` 插进错误文案，形成「暂未收录“null”」。
- `PlaybackController` 对每一笔的 `STROKE_NAME_MISSING` 都设置 `audioWarning`，因此会在 17 笔里反复显示同一警告。

## 解决方案 (Resolution)

- `NativeAudio.prepare` 遇到空名称时抛出 `STROKE_NAME_MISSING`，文案改为「当前笔画名称待核验，暂时无法播报」，不再拼接 `null`。
- `PlaybackController` 在当前字全部笔画名称都缺失时跳过音频警告，动画与翻笔继续；部分笔画名称缺失时仍保留逐笔提示。
- 保留 Web Audio 路径原有的 `STROKE_NAME_MISSING` 行为，不改动已有部分缺名的提示逻辑。

## 防劣化与验证 (Prevention & Verification)

- 新增单测：`prepare(null)`／`prepare(undefined)` 返回 `STROKE_NAME_MISSING` 且文案不含 `null`。
- 新增集成测试：用真实 `NativeAudio` 与 `PlaybackController` 播放 17 笔全空的「膽」，断言不调用原生播放、播放完成、无音频警告。
- `npm test`：131/131，`tmp/naowu-test-all-2.log`。
- Chrome 移动视口实测查询「膽」：页头 `暂缺 / 17 笔`，播放时仅显示「暂缺」笔画名，`#status` 无可见警告，页面无 `null`／`暂未收录`／`待核验` 文本，`tmp/naowu-ui-test.log`。
- iPhone 17 Pro 与 iPad Pro 11-inch 已重新构建、安装、启动；Android `assembleDebug` 成功。

## 关闭复核

- Reviewer：Claude Code/ark-code-latest（非原 Owner，2026-12-02 提交前复核）。
- 状态：空名称错误与真实控制器回归已覆盖；修复进入本次原生音频提交。
