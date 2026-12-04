---
id: T-0026
title: Flutter 工程初始化（app/ 骨架与 ignore 复核）
status: done
owner: "Doubao/doubao"
reviewer: "Claude/ark-code-latest"
depends: [T-0025]
scope:
  - app/
  - docs/tasks/T-0026-flutter-scaffold.md
---

# T-0026：Flutter 工程初始化

## 背景

T-0024 把仓库归拢为 `web/`、`capacitor/`、`data/`、`docs/`，并预置了 `app/` 的 22 条 ignore 规则。T-0025 完成 M0 基线冻结。本卡建 Flutter 工程骨架，把 M1 的地基摆好，不写业务代码。

工具链：`~/dev/flutter`（Flutter 3.47.2 stable / Dart 3.13.2），未加入全局 PATH，调用时用 `export PATH="$HOME/dev/flutter/bin:$PATH"` 或绝对路径。

## 任务

1. `flutter create --org com.forceorigin --project-name bishun --platforms=ios,android app`。
2. 核对工程标识与最低版本：iOS deployment target、bundle id、Android namespace/applicationId、minSdk/targetSdk/compileSdk。
3. 复核 `.gitignore`：生成态被忽略、源码被跟踪、模板内层 `.gitignore` 不吞掉必要文件。
4. 跑 `flutter analyze` 与 `flutter test` 取得基线证据。

## 实测结果（2026-12-04）

- 生成 75 个文件，`pubspec` 描述为「淇淇笔顺：汉字笔顺与拼音学习」；解除 wrapper 忽略后待跟踪 **70 个**（模板源码 67 + `gradlew`/`gradlew.bat`/`gradle-wrapper.jar` 3 个）。
- 标识与版本（E1；iOS/Android SDK 默认值符合方案，namespace 经纠正后符合）：
  - iOS `IPHONEOS_DEPLOYMENT_TARGET = 15.0`、`PRODUCT_BUNDLE_IDENTIFIER = com.forceorigin.bishun`（RunnerTests 为 `com.forceorigin.bishun.RunnerTests`）。
  - Android `namespace = net.icomes.bishun`、`applicationId = com.forceorigin.bishun`。首次 `flutter create` 把两者都设成了 `com.forceorigin.bishun`，与方案第 3 节「Android namespace 仍是 `net.icomes.bishun`，套模板时不可误改」冲突；已按方案改回，并把 `MainActivity.kt` 移到 `net/icomes/`、`package` 同步改为 `net.icomes.bishun`。两者**故意不同**，符合 AGENTS「不要把 applicationId 与 namespace 混改」。
  - Android 走 `flutter.minSdkVersion` 等符号；SDK 内 `FlutterExtension.kt` 实测为 **compileSdk 36 / minSdk 24 / targetSdk 36**（E2：`~/dev/flutter/packages/flutter_tools/gradle/src/main/kotlin/FlutterExtension.kt:23,26,34`）。
- 跟踪 70 个文件、忽略 14 条路径。忽略项均为生成态或 IDE 文件：`.dart_tool/`、`.idea/`、`build/`、`.flutter-plugins-dependencies`、`ios/Flutter/Generated.xcconfig`、`ios/Flutter/ephemeral/`、`ios/Runner/GeneratedPluginRegistrant.{h,m}`、`android/local.properties`、`android/.gradle/`、`android/app/src/main/java/`（只放生成的 `GeneratedPluginRegistrant.java`）、`*.iml`。
- 模板 `.gitignore` 原本忽略 `android/gradlew`、`android/gradlew.bat`、`android/gradle/wrapper/gradle-wrapper.jar`。已删除这三条规则：干净克隆必须能直接跑 `./gradlew`，不能依赖 Flutter 工具链是否补全（E4，不赌）。四条 wrapper 文件（含 `gradle-wrapper.properties`）现均可跟踪，`git check-ignore` 逐项确认未命中。
- `flutter analyze` → `No issues found!`（1.3s，E1，改 namespace 后复跑）。
- `flutter build apk --debug` → **成功**，`app/build/app/outputs/flutter-apk/app-debug.apk`，150,416,148 字节，`assembleDebug` 2031.8s（E1；耗时几乎全在首次依赖下载，非编译）。`aapt2 dump badging` 实测：`package: name='com.forceorigin.bishun'`、`launchable-activity: net.icomes.bishun.MainActivity`、`compileSdkVersion='36'`、`targetSdkVersion:'36'` —— applicationId 与 namespace 分离且各自生效。
- `flutter test` → `All tests passed!`（1/1），但进程不退出；已登记 `ISS-0006`，不作为可自动化的通过证据。

## 验收

| # | 判据 | 结果 |
| --- | --- | --- |
| ① | `app/` 工程可被 `flutter analyze` 零告警 | 通过（E1） |
| ② | 标识与最低版本与方案一致 | 通过（E1）：iOS target 15.0 / bundle `com.forceorigin.bishun`；Android APK 实测 applicationId `com.forceorigin.bishun`、启动 Activity `net.icomes.bishun.MainActivity`、compile/target 36。namespace 首轮误设为 applicationId 同值，已按方案改回并用真机构建产物验证。 |
| ③ | 生成态被 ignore、源码被跟踪 | 通过（E1，`git status --ignored` 与跟踪文件逐项核对）；wrapper 三项已从忽略改为跟踪 |
| ④ | `flutter test` 可作为门禁 | **未达成**，见 ISS-0006 |

## 遗留 / 后续

1. ~~干净克隆下 `flutter build apk` 能否自动补 `gradlew`~~：已改为直接跟踪 wrapper 三项。本机 `flutter build apk --debug` 已成功（E1），但**干净克隆**下的构建仍未跑（E4）。
2. iOS 27.2 Simulator 未安装（`flutter doctor`），真机/模拟器运行验证留到 M2 视觉比对前。
3. ADR-0005（Apple 4.2）与 `docs/product/capacitor-app.md` 的 Flutter 决策回写仍未做。

## 待评审

本卡与 T-0025 的改动一并交独立评审；reviewer 字段由评审方填写。
