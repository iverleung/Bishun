---
id: T-0003
title: 建立 Capacitor 壳并验证原生加密音频播放
status: done
owner: "Doubao/doubao"
reviewer: "Claude Code/ark-code-latest"
depends: [T-0000]
scope:
  - package.json
  - package-lock.json
  - README.md
  - .gitignore
  - tools/build.mjs
  - capacitor.config.*
  - index.html
  - src/
  - tools/app-audio/
  - ios/
  - android/
  - test/
  - docs/adr/ADR-0001-capacitor-native-audio.md
  - docs/product/capacitor-app.md
  - docs/tasks/T-0003-capacitor-audio-pilot.md
  - docs/handoffs/
  - docs/reviews/
---

## 目标

在不包含录音功能的前提下建立 Capacitor 本地壳，以少量内置音频验证原生加密、内存解密、播放、取消及安装包明文检查。此任务不是全量发布。

## 验收标准（可被机器或人客观判断）

- [x] Capacitor 壳加载现有查询与字形，不包含 record/ 或麦克风权限。
- [x] Pilot 加密资源不能作为 MP3 直接解码，密钥不进入 JS／清单／仓库。
- [x] 原生播放不提供明文 URL／字节；`state` 事件只暴露 `{id, phase}`。取消与失败有实测断言：mù 开始／结束、横开始／后台取消、快速切换取消、未收录失败。
- [x] 根路径和 /bishun/ Web 回归保持通过。
- [x] 完成可执行的自动化检查和可用的原生构建验证；未执行的真机／Android 设备项明确标注 E4。
- [x] 独立安全评审完成后提交；`27fb36b` 经 Claude Code 独立只读复核通过（M1 关闭、无 blocker/major），已置为 `done`。

## 验证命令

```bash
npm test
npm run build
npm run docs:check
npm run app:sync
PATH=/opt/homebrew/bin:$PATH npm run app:audio:check
node tools/app-audio/check-package.mjs

# XCUITest 需要 iOS 17+ 测试运行时；在 GUI Terminal 会话执行，避免本机
# DTServiceHubClient 无法 bless service hub。必须核对 Executed N tests。
xcodebuild test -project ios/App/App.xcodeproj -scheme App \
  -destination 'platform=iOS Simulator,id=<UDID>' \
  -resultBundlePath tmp/T0003-xcresult-$(date +%Y%m%d-%H%M%S).xcresult

# Android 可用时执行
cd android && ./gradlew assembleDebug
```

## 已知约束

- `npm run app:audio:check` 依赖 `ffprobe`；工具缺失时 fail-closed 是预期行为。
- UITest 部署目标 17.0，App 部署目标 15.0；不为对齐引入 XCTest 链接警告。
- 后台用例断言“取消 + 不再是播放中”；实测 `activate()` 后 WebView 可能回到首页，因此不强制断言“继续／重播”。`已取消 heng` 用于区分自然结束。
- Release 构建不包含 `-BishunSlowNativeAudio` 调试减速分支；取消类 UI 测试验证的是状态机与取消路径，生产速率（1.5 秒）下的时间窗口为 E4。
- iOS 在 `willResignActive`、Android 在 `handleOnPause` 取消；来电、控制中心、通知中心等短暂失活也会中断播放，Pilot 接受该范围。

## 环境与批准

用户已批准 Capacitor 依赖和原生工程实施；不部署、不连接付费服务、不读取秘密文件。完全离线，无录音功能。

## 相关决策 / 文档

- [产品批准范围](../product/capacitor-app.md)
- [ADR-0001](../adr/ADR-0001-capacitor-native-audio.md)
- [App 封装方案](../App封装方案.md)
- [独立安全评审](../reviews/T-0003-independent-audio-review.md)
- [第一轮 Owner 处理记录](../reviews/T-0003-owner-response-20261120.md)
- [独立复审](../reviews/T-0003-independent-rereview-20261120.md)
- [第二轮 Owner 处理记录](../reviews/T-0003-owner-response-20261123.md)
- [最新交接](../handoffs/20261123-doubao-T-0003.md)
- 关闭复核：Claude Code/ark-code-latest，2026-11-23，结论通过
