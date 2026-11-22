# T-0003 Owner 回应：独立复审（2026-11-20）处理记录 — 2026-11-23

- 对象：独立复审对 `baf90ca` 的 major／minor／nit 意见。
- Owner：Doubao/doubao。
- 性质：Owner 自述，不是独立评审；T-0003 保持 `in-review`，关闭仍需新的独立复核。

## M1（major）旧会话补偿取消误取消新会话 — 已修复

- 删除 `src/platform/audio/native-audio.js` 中 `play()` 返回后的补偿 `cancel()`。原生 `play()` 已先 `stopActive()`，桥消息按序分发，无需 JS 再补取消。
- 删除 `src/web/app.js` 中“收到 `cancelled` 就暂停当前控制器”的联动。该事件没有会话标识，无法证明属于当前会话；后台暂停由 `visibilitychange`／`pagehide` 与原生失活处理负责。
- `player.stopAudio()` 保留：查询对话框打开时显式停止任何仍在播的原生音频，避免动画先结束而音频继续。
- 新增单测：`late resolution from an aborted session does not cancel the next session`。用可控 bridge 让旧 `play('mu')` 晚于新 `play('heng')` resolve，断言调用序列为 `play:mu → cancel → play:heng`，旧会话不再追加 `cancel`（E1，`npm test` 通过）。
- 现有取消单测的期望计数同步下调：`abort` 只触发一次取消，晚到的 `play()` 结果不追加。

## m1（minor）取消用例依赖 DEBUG 减速 — 部分处理，时间窗口降为 E4

- `-BishunSlowNativeAudio` 仍只在 `#if DEBUG` 生效，用于在 1.5 秒 Pilot 上获得稳定可中断窗口。
- 未单独复跑生产速率下的后台／快速切换用例；本轮 5 条通过证明的是状态机与取消路径，不证明生产速率下的实际时间窗口。
- 交接与本文明确将该时间窗口标为 E4。

## m2（minor）Android 未收录 id 不发 `failed` — 已修复

- `NativeAudioPlugin.java` 在资源 id 非 `mu`／`heng` 时先 `emit("failed", id)` 再 `call.reject()`，与 iOS 行为一致。
- 正常 UI 路径仍由 JS `prepare()` 提前拦截；本次以 `assembleDebug` 验证编译。

## m3（minor）前次“有条件通过”评审未归档 — 已注明来源

- 前次“有条件通过”结论来自会话转述，仓库内没有对应原文；不伪造评审文件。
- 在 `docs/reviews/T-0003-owner-response-20261120.md` 顶部补充来源说明与判据摘要（B1／M1／M2／m1、后台“合理暂停”要求），使后续 Reviewer 能追溯本轮修复依据。
- `docs/reviews/T-0003-independent-rereview-20261120.md` 由独立 Reviewer 提供，已随本轮一并归档提交。

## n1（nit）文档计数 — 已改为时点表述

- 2026-11-20 交接改为“当时 78 份 Markdown”，避免与后续文档数量冲突。

## n2（nit）`willResignActive` 取消范围 — 已写入边界

- 任务卡“已知约束”注明：来电、控制中心、通知中心等短暂失活也会取消播放；Pilot 接受该范围，若产品要求仅真正后台取消，应改用 `didEnterBackground` 并重新补证。

## n3（nit）后台 UI 状态断言 — 保留弱断言并说明

- 尝试显式断言“继续／重播”之一时，实测 `activate()` 后 WebView 回到首页，lesson 控件不存在，断言不稳定。
- 最终保留“无‘播放’按钮 + 无声音失败提示”，核心结论由 `原生音频已取消 heng` 正向断言承担；该限制已写入代码注释与交接。

## 验证证据（E1）

| 项目 | 结果 |
|---|---|
| `npm test` | 128 / 128 通过 |
| iOS XCUITest | 5 条执行，0 失败；`tmp/T0003-xcresult-20261123-020030.xcresult` |
| `npm run build` | 成功 |
| `npm run docs:check` | 通过，0 断链 |
| `npm run app:sync` / `app:audio:check` | 成功 / PASS |
| Android `assembleDebug` | 成功；无设备运行（E4） |

## 仍需独立 Reviewer

1. 复核 M1 修复后是否还存在跨会话污染（重点检查 `stopAudio()` 与原生 `stopActive()` 的时序）。
2. 判定 m1 生产速率时间窗口降为 E4 是否可接受。
3. 决定 T-0003 是否可从 `in-review` 置为 `done`；Owner 不自审关闭。
