---
id: T-0020
title: Capacitor App 音频加密保护加固（门禁、R8、NDK 密钥重组与 ADR 勘误）
status: done
owner: "Claude Code"
reviewer: "Antigravity（独立评审，非 Claude Code）"
depends: [T-0005]
scope:
  - tools/app-audio/check-package.mjs
  - tools/app-audio/prepare.mjs
  - android/app/build.gradle
  - android/app/proguard-rules.pro
  - android/app/src/main/cpp/
  - android/app/src/main/java/net/icomes/bishun/NativeAudioPlugin.java
  - ios/App/App/NativeAudioPlugin.swift
  - test/native-audio.test.js
  - test/app-audio-package.test.js
  - .gitignore
  - docs/adr/ADR-0001-capacitor-native-audio.md
  - docs/tasks/T-0020-app-audio-hardening.md
  - docs/handoffs/
---

## 目标

落实经独立复核通过的 [音频加密保护加固方案（R2）](../reviews/20261202-app-audio-hardening-plan.md) 中的 **P0-1、P0-2、P1-1 与 P2**：

1. **P0-1 门禁补全**：扩展 `tools/app-audio/check-package.mjs`，覆盖同步后原生 `public/` 目录（含 `--strict-sync` fail closed）、整个排除目录（`audio/`、`hanzi-writer-data/`、`record/`、`legacy/`）、NDK 生成源文件 gitignore 检查，以及 `--archive <path>` 对最终 `.apk`/`.ipa` 归档的解包全量校验。
2. **P0-2 Android R8 基线**：在 `android/app/build.gradle` 的 `buildTypes.release` 开启 `minifyEnabled true` 与 `shrinkResources true`，在 `proguard-rules.pro` 保留最小规则。
3. **P1-1 Android NDK 密钥重组**：将 `NativeAudioKey` 密钥分段材料与重组逻辑下沉到轻量 C/C++ 原生库（`libnative_audio_key.so`，CMake 3.22.1 + 固定 NDK 版本），开启 `-fvisibility=hidden` 与 Release 符号 strip，保留 Java `Cipher("AES/GCM/NoPadding")` 与 `MediaDataSource`，完善 `System.loadLibrary`/JNI/空密钥失败路径。
4. **P2 文档勘误与内存卫生**：为 `ADR-0001` 增加“实现勘误/后续修订”（保留历史正文）；为两端 `NativeAudioPlugin` 补充非阻断 best-effort 临时密钥/明文缓冲区清零（先停播并释放播放器，再清零 `MemoryDataSource` 字节数组）。

## 范围与不做

- **不做 P1-2（Per-file 密钥派生）**：按 R2 评审结论，本轮保持单把全局 AES-256-GCM 密钥与既有 `.bin` 封装格式。
- **不改前端 JS 桥接契约**：`src/platform/audio/native-audio.js` 继续只传资源 ID，不新增密钥、明文 URL 或解密字节接口，不增加 Web Audio 回退。
- **严禁读取或输出** `.env`、生成后的 `NativeAudioKey.*` / C++ 密钥头文件内容、或密文内容；密钥源文件与密文目录继续保持被 `.gitignore` 忽略。
- 保护工作区已有未提交改动；本轮不执行 `git commit`。

## 验收标准（可被机器或人客观判断）

- [x] `tools/app-audio/check-package.mjs` 支持：
  - 检查 `dist-app/` 及存在时的 `ios/App/App/public/`、`android/app/src/main/assets/public/`（`--strict-sync` 下缺失或不可读 fail closed）；
  - 禁止出现明文音频及 `audio/`、`hanzi-writer-data/`、`record/`、`legacy/` 整个目录；
  - 检查 Android NDK 生成的密钥源文件存在且被 `git check-ignore` 忽略；
  - `--archive <path>` 可解包 `.apk`/`.ipa` 校验无明文音频/排除目录、1,507 条密文 ID/数量/`bytes + 28` 长度一致，且 Android APK 含预期 ABI 的 stripped `.so`（工具缺失/归档不可读/不符均 fail closed）。
- [x] 新增单测 `test/app-audio-package.test.js`（或扩展现有测试）使用合成归档覆盖 `check-package.mjs` 的通过与 fail-closed 失败路径。
- [x] `android/app/build.gradle` 固定 NDK 与 CMake 版本，Release 开启 `minifyEnabled true`、`shrinkResources true`；`proguard-rules.pro` 仅保留最小必要规则，确保 `NativeAudioPlugin` 与 JNI 绑定在 Release 下可用。
- [x] `android/app/src/main/cpp/` 实现轻量 `libnative_audio_key.so`（`-fvisibility=hidden`、Release strip、explicit `RegisterNatives` 或保留 `native` 方法签名）；`NativeAudioPlugin.java` 在 `loadLibrary`/JNI 异常/空密钥时走 `emit("failed", id)` + `call.reject(...)`。
- [x] `NativeAudioPlugin.swift` 与 `NativeAudioPlugin.java` 补充 best-effort 临时密钥/明文清零，且在 Android 所有释放路径确保先停播/释放 `MediaPlayer` 再擦除 `MemoryDataSource`。
- [x] `ADR-0001` 完成实现勘误；`npm test`、`npm run build`、`npm run app:build`、`npm run app:audio:check`（含 `--strict-sync` 与 `--archive` 检查最终生成的 Release APK）及 `android/gradlew -p android assembleDebug assembleRelease` 全部通过（无真机/模拟器时明确标 E4）。

## 验证命令

```bash
npm test
npm run build
npm run app:build
npx cap sync
node tools/app-audio/check-package.mjs --strict-sync
android/gradlew -p android assembleDebug assembleRelease
node tools/app-audio/check-package.mjs --archive android/app/build/outputs/apk/release/app-release-unsigned.apk
npm run docs:check
```

## 独立评审与验收结论（2026-12-02）

- **Reviewer**：Antigravity（独立评审，非实现方 Claude Code）。
- **结论**：**通过（0 Blocker / 0 Major / 1 Minor）**。代码实现、门禁边界、NDK/R8 工程契约、内存释放顺序与 `ADR-0001` 勘误均符合 R2 加固方案要求。
- **Minor（非阻断）**：`test/app-audio-package.test.js` 已新增并通过（5/5），但尚未加入 `package.json` 的 `test` 脚本列表（因 `package.json` 不在本任务写范围），后续整理提交时可一并纳入。
- **Reviewer 实测证据（E1）**：
  - `npm test`：48/48 字、233/233 笔，Node 250/250 通过，0 失败。
  - `node --test test/app-audio-package.test.js`：5/5 通过。
  - `node tools/app-audio/check-package.mjs --strict-sync --archive android/app/build/outputs/apk/release/app-release-unsigned.apk`：通过（`1507` 条加密资源 per platform、生成密钥源已忽略、APK 无明文/排除目录且双 ABI `libnative_audio_key.so` 已 strip）。
  - `npm run docs:check && git diff --check`：148 份 Markdown 本地相对链接通过，无 whitespace 错误。
  - `git status --short` 核对：密钥材料、`SecureAudio/`、`secure-audio/` 与构建产物均未被跟踪。
- **E4 边界**：本轮未在 Android/iOS 真机或模拟器运行 Release 包（R8 + JNI 真实播放/取消/前后台回归及 iOS `.ipa` 归档检查仍待上机/打包时实测）。

## 相关文档

- [音频加密保护加固方案（R2）](../reviews/20261202-app-audio-hardening-plan.md)
- [R2 独立评审报告](../reviews/20261202-app-audio-hardening-plan-claude-review.md)
- [ADR-0001](../adr/ADR-0001-capacitor-native-audio.md)
