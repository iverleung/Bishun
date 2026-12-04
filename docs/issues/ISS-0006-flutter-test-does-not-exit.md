---
id: ISS-0006
title: 本机 flutter test 测试通过但进程不退出（frontend_server 收尾挂起）
status: open
severity: major
affected:
  - app/
introduced_in: ""
resolved_in: ""
regression_test: ""
---

## 现象 (Symptoms)

在本机（macOS 27.0.1 / Xcode 27.2 / Flutter 3.47.2 stable，SDK 在 `~/dev/flutter`）执行 `flutter test`：

- 测试**实际执行并通过**：`00:00 +0: loading .../widget_test.dart` → `00:00 +1: All tests passed!`
- 但 `flutter test` 进程**不返回**，一直挂到被外部杀死；残留 `flutter_tools.snapshot test` 与 `flutter_tester` 进程。
- 前一阶段观察到的「frontend_server_aot 编译 30 分钟无进展、CPU 0%」是这个现象的表象：测试已经跑完，`| tail` 在等 EOF 所以看不到输出；真正挂起的是收尾阶段（日志末尾停在 `killing pid <n>`）。

最小复现（E1）：`flutter create --project-name mini --platforms=ios tmp/mini_flutter` 后在该目录 `flutter test`，同样「All tests passed! 但不退出」。因此**与 Bishun 工程无关，是本机 Flutter 工具链问题**。

## 影响 (Impact)

- 任何 `flutter test` 都不能当 CI 门禁直接使用：会永久阻塞调用方。
- 手动验收可以拿到结果，但必须「输出重定向到文件 + 定时读文件」并手动杀进程。
- `flutter analyze`（0.7s，No issues found）与 `dart compile exe`（2.7s 成功）均正常，说明不是 Dart 整体失效，范围只在 `flutter_tools test` 的收尾。
- 不影响 M1 写代码，但影响「测试作为验收证据」的自动化。

## 根因 (Root Cause)

未定位。已排除：

- 工程侧配置（最小工程同样复现）。
- 沙箱无 PTY（`script -q /dev/null flutter test` 同样挂起）。
- Dart 编译链整体（`dart compile exe` 正常）。
- **Flutter 版本本身**（E1，2026-12-04 复测）：SDK 由 3.47.2 / Dart 3.13.2 升到 **3.50.1 / Dart 3.14.0** 后，同样的挂起仍复现（`tmp/app-test-350.log` 停在 `All tests passed!`，无 `EXIT=` 行）。故排除「3.47.2 特有缺陷」。

可疑方向（E4，未验证）：macOS 27.0.1 与 flutter_tools test harness 的兼容性；harness 关闭 socket server 时的阻塞。

## 决策与处置 (Resolution)

暂不处理，先记录。M1 期间的临时验收方式：`flutter test --reporter expanded > tmp/app-test.log 2>&1 &` + 读日志确认 `All tests passed!` + `pkill -9 -f "flutter_tools.snapshot test"`。

若后续需要正式 CI 门禁，候选方案：改用 `flutter test --machine` 并在测试结束后主动终止进程；或把可在纯 Dart 下跑的断言移到 `dart run tool/*.dart`（E1：`dart run` 正常退出，T-0027 的 `verify_pack.dart` 与 `self_check_reader.dart` 均按此方式验收）。

~~升级 Flutter 到最新 stable~~ 已执行且无效（3.50.1 仍挂起），该候选作废。

## 备注

- 环境：`flutter doctor` 另报「iOS 27.2 Simulator not installed」，影响真机/模拟器运行验证，与本 issue 无关，另行跟踪。
- 证据：`tmp/app-test.log`、`tmp/flutter-test-verbose.log`、`tmp/fs-sample.txt`（采样失败，未取得栈）。
- 复测（2026-12-05，E1）：`app/test/` 新建最小用例（`expect(1 + 1, 2)`）后，
  `flutter test > tmp/flutter-test2.log` 在 70 s 后仍无 `EXIT=` 行，日志尾为
  `00:00 +1: All tests passed!`；残留 `flutter_tools.snapshot test` 进程（PID 42854）
  需 `kill -9`。与上述结论一致，维持 open。
