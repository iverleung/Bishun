---
id: ISS-0002
title: 米字格单字页双击会放大页面
status: fixed
severity: minor
affected:
  - src/web/style.css
  - src/web/prevent-double-tap-zoom.js
  - src/web/app.js
  - test/browser-drawer-swipe.mjs
  - ios/App/AppUITests/AppUITests.swift
introduced_in: ""
resolved_in: ""
regression_test: test/browser-drawer-swipe.mjs
---

## 现象与复现 (Symptoms)

- 在 iPhone 的米字格单字页快速点击两下，页面被放大，页头和播放区被推出可视区。
- 放大后需要手动缩放或重新进入页面才能恢复，影响单字查看与连续切换。

## 根因分析 (Root Cause)

- 页面级 `html/body` 没有声明 `touch-action`，`.stage` 还显式允许 `pinch-zoom`，WKWebView 将双击识别为页面缩放。
- 仅靠 CSS 在部分 WebKit 版本或手势竞争下不一定稳定，缺少对第二次 `touchstart` 的兜底拦截。

## 解决方案 (Resolution)

- `html, body` 设置 `touch-action: manipulation`，保留普通平移与捏合缩放，禁掉双击缩放。
- `.stage` 从 `pan-y pinch-zoom` 改为 `pan-y`，继续保留纵向滚动与横向自定义滑动。
- 练习模式 `.stage` 改为 `manipulation`，练习层自身的 `touch-action: none` 不变。
- 新增 `bindDoubleTapZoomGuard`：仅在单字页且非练习时，对 300ms／30px 内的第二次 `touchstart` 调用 `preventDefault`；按钮、链接、输入框等交互目标跳过；同时拦截 `dblclick`。

## 防劣化与验证 (Prevention & Verification)

- `test/browser-drawer-swipe.mjs` 断言 `#stage=pan-y`、`body=manipulation`，并用 CDP 连续两次触摸断言第二次 `touchstart` 的 `defaultPrevented=true`。
- 2026-11-23 复跑：全部检查通过，`tmp/browser-drawer-swipe-double-tap-4.log`。
- `npm test` 130/130，`tmp/double-tap-test-2.log`。
- iPhone 17 Pro 已重新构建、安装并启动，截图 `tmp/qiqi-double-tap-iphone.png`；真机双击手势仍需人工确认。
- XCUITest 新增 `testDoubleTapLessonDoesNotZoom`；本轮模拟器 instruments service hub 无法连接，未执行成功，待模拟器环境恢复后复跑。

## 关闭复核

- Reviewer：Claude Code/ark-code-latest（非原 Owner，2026-12-02 提交前复核）。
- 状态：修复、CSS 与浏览器回归一致；真机双击手势仍需人工确认。
