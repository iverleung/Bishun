---
id: T-0025
title: M0 基线冻结与结构止血复核
status: done
owner: "Doubao/doubao"
reviewer: "Claude/ark-code-latest"
depends: [T-0024]
scope:
  - web/tools/check-app-sync-parity.mjs
  - web/test/app-sync-parity.test.js
  - web/package.json
  - package.json
  - docs/tasks/T-0025-m0-baseline-freeze.md
  - docs/handoffs/20261204-doubao-T-0025-m0.md
  - docs/issues/ISS-0006-flutter-test-does-not-exit.md
---

# T-0025：M0 基线冻结与结构止血复核

## 背景

方案 `docs/Flutter重写方案.md` 第 5 节把 M0（0.5 周）定义为「基线冻结与结构止血」，排在 M1 写业务代码之前。任务卡 T-0024 已完成 `.gitignore` 与阶段 A 其余项，本卡只做三件事：给产物基线一个可执行的差分工具、复核 ignore 规则、把基准写进本卡。

M0 **不创建** Flutter 工程：`app/` 骨架属于 M1。（开工时未确认到本机 SDK；随后确认 SDK 在 `~/dev/flutter`，Flutter 3.47.2，已由 T-0026 建骨架。）

## 任务

1. 产出三处产物（`web/dist-app`、`capacitor/ios/App/App/public`、`capacitor/android/app/src/main/assets/public`）的内容一致性检查脚本，跑通并输出差异清单。
2. 复核 `git check-ignore` 对 `app/.dart_tool`、`app/build`、`app/assets/pack`、`app/ios/Pods` 的命中情况。
3. 把基线提交哈希与产物哈希记录在本卡（见下）。

## 基线记录（2026-12-04）

- 起算提交：`aa6cb02`（T-0024 阶段 B 交接），分支 `main`，工作区干净。
- 三处产物：**完全一致**（0 差异）。方案第 5 节记录的「Android 是旧 bundle `main-Dtsf-cZH.js`」在阶段 B 的 `cap sync` 后已消除，当前三处同为 `main-CS0G_RBh.js`。
- 文件数：`dist-app` 9925；`ios/.../public` 9927；`android/.../public` 9927。差的 2 个是 cap sync 注入的 `cordova.js`、`cordova_plugins.js`，检查脚本按白名单排除。
- 产物指纹（sha256 前 16 位，完整值可由 `npm run app:parity -- --report` 复现）：

| 文件 | 指纹 |
| --- | --- |
| `index.html` | `63322244ab929dad` |
| `assets/main-CS0G_RBh.js` | `5626192b4a6df453` |
| `assets/index.esm-KySuK0rr.js` | `45006a6bf91e4911` |
| `assets/legacy-S1C2tu7n.js` | `87a231fadeba8e12` |
| `assets/print-C295WF7E.js` | `02bc4b3e6a2dae7f` |
| `assets/record-DKwvHokz.js` | `f535709de3f16515` |
| `assets/share-Cw6lYidD.js` | `c56fa551f93992d3` |
| `assets/resource-url-BjbKt0lm.js` | `05c5f04f98be7c65` |
| `assets/modulepreload-polyfill-B5Qt9EMX.js` | `d2a32840421496e8` |

- 构建基准（沿用 T-0024 实测，E1）：`npm test` 253/253、`npm run build` 主包 686.26 kB、`npm run app:build` 主包 82.97 kB 且 31 条密文、`resources:check` 9574 字 / 32,244,361 bytes。

## 方案 M0 产出②的复核（`--refs-dir` 全链路）

T-0024 已完成 `--refs-dir` 改造，本卡按方案要求复核落地状态：

- `web/tools/proofread-textbooks.py:338` 与 `web/tools/prepare-textbook-pilot.py:17` 均提供 `--refs-dir`，命令行未知参数会显式失败（`prepare-textbook-pilot.py:18` 注释与实现一致）。
- 逻辑来源 ID 仍是 `refs/<name>.pdf`（`proofread-textbooks.py:20,134`），与物理位置无关，符合方案「避免 corrections 哈希链连锁重生成」的要求。
- 负例实测（E1）：`--check --refs-dir /Users/iver/Backups/does-not-exist` → 输出 `Textbook workbook not found in …`，**退出码 1**，未回落到默认目录。
- 未跑真实校对（`ISS-0004` 的 row 49 失败仍在），因此本卡只复核参数链路，不宣称校对通过。

## 验收

| # | 判据 | 结果 |
| --- | --- | --- |
| ① | 一致性检查脚本可跑并输出差异清单 | 通过：`npm run app:parity` → ios ✓ / android ✓，退出码 0（E1） |
| ② | `git check-ignore` 四项命中 | 通过：`app/.dart_tool`、`app/build`、`app/assets/pack`、`app/ios/Pods` 全部命中，另测 `.flutter-plugins`、`app/android/**/.gradle`、`app/ios/DerivedData` 也命中（E1） |
| ③ | 基线提交哈希与产物哈希写入任务卡 | 通过：见上表（E1） |

- Flutter 骨架另立 `T-0026`：本卡不创建 `app/` 工程，避免把 M1 的范围混进 M0 的验收。

- 差异检测能力：三类差异各有负例实测（E1）。`web/test/app-sync-parity.test.js` 用 `mkdtemp` 造独立 fixture，覆盖 `missing-in-native`、`content-differs`、`extra-in-native`、`type-differs`（普通文件 vs 符号链接）、空文件、大小写、目录不存在（抛 `ENOENT_DIR` 而非静默通过）、`fingerprint` 口径，共 10 条；`npm test` 由 253 增至 **263/263**。真实产物未被改动。
- 比较口径的边界：只比存在性、字节内容与「普通文件/符号链接」类型；不比 mode、空目录、链接目标路径。`cordova.js`、`cordova_plugins.js` 仅按根级相对路径白名单排除，且不校验其内容——报告「一致」时含此前提。
- 运行代价：9,925 文件 × 2 个 target 约 4 万次读取，手测秒级；未做逐次提交级实测（E3），仅作手动/发布前门禁。
- 未命中项记录：额外测的 `app/android/app/src/main/assets/public/index.html` 未命中 ignore。Flutter 工程不会在该路径生成 `public`，故不补规则；若 M1 之后出现该目录，说明有旧 Capacitor 产物被误拷进 `app/`，应删而不是忽略。

## 未做 / 留给后续

- `flutter create app` 已由 T-0026 执行；本卡不再涉及（SDK 在 `~/dev/flutter`，未加入全局 PATH）。
- 双端 Xcode／Gradle clean build 仍为 E4，属 M5 出包阶段。
- 本卡改动需独立评审后再提交（按 AGENTS.md，Owner 不得自评）。
