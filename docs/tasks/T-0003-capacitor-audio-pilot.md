---
id: T-0003
title: 建立 Capacitor 壳并验证原生加密音频播放
status: in-review
owner: "Claude Code/ark-code-latest"
reviewer: "Claude Code independent review/ark-code-latest"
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
- [x] 原生播放不提供明文 URL／字节，支持取消与失败，禁止明文回退。
- [x] 根路径和 /bishun/ Web 回归保持通过。
- [x] 完成可执行的自动化检查和可用的原生构建验证，未执行的真机项明确列出。
- [x] 独立安全评审完成后提交。

## 验证命令

```bash
npm test
npm run build
node tools/app-audio/check-package.mjs
xcodebuild -project ios/App/App.xcodeproj -scheme App -configuration Debug \
  -sdk iphonesimulator -destination 'platform=iOS Simulator,name=Bishun XCUITest' \
  CODE_SIGNING_ALLOWED=NO test
# Android 可用时执行 assembleDebug 及设备安装检查。
```

## 环境与批准

用户已批准 Capacitor 依赖和原生工程实施；不部署、不连接付费服务、不读取秘密文件。完全离线，无录音功能。

## 相关决策 / 文档

- [产品批准范围](../product/capacitor-app.md)
- [ADR-0001](../adr/ADR-0001-capacitor-native-audio.md)
- [App 封装方案](../App封装方案.md)
- [独立安全评审](../reviews/T-0003-independent-audio-review.md)
