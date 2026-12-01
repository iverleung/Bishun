---
id: T-0005
title: 扩展原生加密音频到全量读音与笔画音
status: done
owner: "Doubao/doubao"
reviewer: "Claude Code/ark-code-latest（独立会话，非 Doubao）"
depends: [T-0003]
scope:
  - tools/app-audio/prepare.mjs
  - tools/app-audio/check-package.mjs
  - src/platform/audio/native-audio.js
  - ios/App/App/NativeAudioPlugin.swift
  - ios/App/AppUITests/AppUITests.swift
  - android/app/src/main/java/net/icomes/bishun/NativeAudioPlugin.java
  - test/native-audio.test.js
  - docs/adr/ADR-0002-full-native-audio.md
  - docs/product/capacitor-app.md
  - docs/tasks/T-0005-full-native-audio.md
  - docs/handoffs/
  - docs/reviews/
---

## 目标

把 T-0003 的两条 Pilot 音频扩展为全部 1468 条读音与 31 条笔画音，仍使用原生 AES-256-GCM 内存解密播放，不向 WebView 暴露明文或密钥。

## 验收标准（可被机器或人客观判断）

- [x] 加密准备生成 1499 条资源，iOS／Android 各 1499 个 `.bin`。
- [x] 原生插件不再使用 `mu`／`heng` 白名单，按资源 ID 校验并读取文件。
- [x] JS 读音使用 catalog `id`，笔画使用 `text → id`，不新增明文回退。
- [x] 单测覆盖全部 1499 条 catalog 映射与未知笔画拒绝。
- [x] XCUITest 5/5 通过（`tmp/T0003-xcresult-20261123-095743.xcresult`），含“继 jì”走原生音频与后台取消；后台取消用例按 `stroke-` 前缀断言，避免依赖具体笔画时序。
- [x] 独立 Reviewer 复核后关闭。

## 验证命令

```bash
node tools/app-audio/prepare.mjs
npm test
npm run app:sync
PATH=/opt/homebrew/bin:$PATH npm run app:audio:check
npm run build
cd android && ./gradlew assembleDebug
```

## 独立评审结论（2026-12-02）

- Reviewer：Claude Code/ark-code-latest（独立会话，非 Owner Doubao）。
- 结论：作为非发布版可提交，无 blocker。ID 校验、明文回退边界、nonce/tag/ciphertext 顺序及原生解密契约一致。
- 指定 key 文件和两个 SecureAudio 目录的 tracked 数及未忽略 untracked 数均为 0；未读取密钥或密文内容。
- 包检查改用 catalog 集合与长度校验，不再依赖不稳定的 ffprobe 密文识别；后续发布仍需按加固方案检查最终 IPA/APK，不把本次提交视为发布级安全验收。

真机安装使用 Xcode 自动签名，团队 `8R969W4JUL`；UI 测试需 GUI Terminal。

## 环境与批准

用户于 2026-11-23 明确要求全量音频；当时不部署、不推送。2026-12-02 用户另行授权整理提交并推送；资源生成目录、密钥和 App 明文音频仍不得提交。

## 相关决策 / 文档

- [ADR-0002](../adr/ADR-0002-full-native-audio.md)
- [T-0003 Pilot](T-0003-capacitor-audio-pilot.md)
- [产品范围](../product/capacitor-app.md)
