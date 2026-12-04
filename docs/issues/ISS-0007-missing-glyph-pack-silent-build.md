---
id: ISS-0007
title: 字形包缺失时 flutter build 静默成功，产物缺 asset
status: fixed
severity: major
affected:
  - app/pubspec.yaml
  - app/android/app/build.gradle.kts
  - app/ios/Runner.xcodeproj/project.pbxproj
  - web/tools/app-pack/ensure-pack.mjs
introduced_in: ""
resolved_in: 151af15
regression_test: npm run app:pack:check
---

## 现象 (Symptoms)

字形包是构建产物、按约定不入 Git（根 `.gitignore` 的 `app/assets/pack/`），
但 `app/pubspec.yaml` 把它声明为 asset。干净克隆后该目录不存在，此时构建**不会失败**：

- `flutter build apk --debug`：先打印
  `Error: unable to find directory entry in pubspec.yaml: .../app/assets/pack/`，
  紧接着 `✓ Built build/app/outputs/flutter-apk/app-debug.apk`，**退出码 0**。
- `flutter build ios --release`：同样退出码 0，`Runner.app` 从正常的 **26.1 MB 掉到 15.1 MB**
  ——差值正好是 10.39 MiB 的 pack。

装到设备后才会在首启报 `PackInstallException`。

## 影响 (Impact)

- 干净克隆与 CI 会产出「构建成功」但运行即崩的包，问题被推迟到真机验收才暴露。
- 外部唯一信号是产物体积（iOS 26.1 → 15.1 MB），但构建日志里没有失败标记，没人会主动核对。
- 与「构建失败」相比更危险：失败会立刻被看见，静默成功不会。

## 根因 (Root Cause)

Flutter 对 `pubspec.yaml` 声明但实际不存在的 asset 目录只打印 Error 并继续构建；
AGP 与 Xcode 都不校验该目录，因此整条链路没有任何一处能拦住缺失的 pack。

## 决策与处置 (Resolution)

不改动「产物不入库」的既有约定（10.4 MiB 二进制会随字库变动反复膨胀），改为补齐入口 + 硬门禁：

1. 新增 `web/tools/app-pack/ensure-pack.mjs`：幂等补齐。`glyphs.pack` / `glyphs.idx`
   的字节数与 sha256 都与 `pack-meta.json` 一致时只校验并跳过，否则调用 `build-pack.mjs` 全量重建。
   `--check` 只检查不写文件。
2. 新增命令：`npm run app:pack`、`npm run app:pack:check`（根与 `web/` 各一份，后者走 workspace）。
3. Android：`app/android/app/build.gradle.kts` 在 `preBuild` 前检查
   `assets/pack/glyphs.pack` 是否存在，缺失抛 `GradleException` 并提示补救命令。
   刻意**只查文件存在性、不调 node**，避免给构建引入额外的 PATH 依赖。
4. iOS：`Runner` target 新增 `Verify Glyph Pack` shell phase，排在 Flutter 的 `Run Script` 之前，
   缺包直接 `exit 1`。
5. `app/README.md` 从模板重写，写清首次构建、本坑、以及 [[ISS-0006]] 相关的验收方式。

## 验证 (E1)

- 移走 `app/assets/pack/` 后构建：Android `BUILD FAILED in 1s`、退出码 1，消息含
  「先在仓库根执行 npm run app:pack」；iOS `Encountered error while building for device`、退出码 1。
- 补齐后构建：Android release 5.1 s 产出 56.0 MB APK；iOS release 22.0 s 产出 26.1 MB Runner.app。
- 打包确定性：目录移走后连续重建三次，`glyphs.pack` sha256 恒为
  `43d897b9dbc06d6df102935b31414621e72d0617bff1b38532187241579fac80`，与移走前的备份逐字节一致。
- `npm run docs:check`：178 份 Markdown 的本地相对链接均可解析。

## 备注

- 若将来引入 CI，门禁应包含 `npm run app:pack:check`（只读，不写工作区）。
- iOS 的 phase 直接手写在 `project.pbxproj` 里，改动后用 `xcodebuild -list` 确认工程仍可解析。
