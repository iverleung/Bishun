# T-0003 独立复审结论 — 2026-11-20

- 被评审对象：提交 `baf90ca`（基线 `df31333`），工作区 HEAD 为 `8fe189e`（仅新增评审请求文档）。
- 作者：Doubao/doubao。
- Reviewer：WorkBuddy/Hunyuan Hy（独立会话，与 Owner 不同执行方）。
- 依据：[任务卡](../tasks/T-0003-capacitor-audio-pilot.md)、[交接](../handoffs/20261120-doubao-T-0003.md)、[Owner 回应](T-0003-owner-response-20261120.md)、[前次安全评审](T-0003-independent-audio-review.md)、[ADR-0001](../adr/ADR-0001-capacitor-native-audio.md)、[已批准产品范围](../product/capacitor-app.md) 与 `baf90ca` 完整 diff。
- 性质：只读复审。未改源码、未提交、未推送、未部署；唯一新增文件为本结论。

## 结论

**有条件通过**。5 条 XCUITest 与全部只读检查均已独立复跑通过，后台“已取消但允许动画自然完成后显示重播”的口径在 Pilot 范围内**可接受，不构成阻止项**。但存在 1 项 major（旧会话补偿取消可能取消新会话，违反项目“过期回调不得修改新会话”约定）与 2 项需补证事项；在 M1 修复或用户明确豁免前，**不建议将 T-0003 置为 `done`**，任务卡应保持 `in-review`。

## 独立验证结果

| 检查 | 结果 | 证据等级 |
|---|---|---|
| `npm test` | 127/127 通过，0 失败 | E1 本轮实测 |
| `npm run build` | 成功；产物 `dist/assets/main-BxKXzKgJ.js` | E1 本轮实测 |
| `npm run docs:check` | 79 份 Markdown、0 断链（写本结论后为 80 份，多出的两份是评审请求与本结论） | E1 本轮实测 |
| `npm run app:audio:check` | PASS：无明文音频、无录音页、密文不可直接解码、密钥源被忽略 | E1 本轮实测 |
| `git diff --check` | 无输出；工作树干净 | E1 本轮实测 |
| XCUITest 结果包 | `xcresulttool` 显示 `totalTestCount=5`、`passedTests=5`、`failedTests=0`，5 条用例逐条 Passed；日志 `Executed 5 tests` | E1 本轮实测 |
| 测试 bundle 与源码一致性 | `dist/`、`dist-app/`、`ios/App/App/public/` 的 `main-BxKXzKgJ.js` SHA-256 完全相同；同步目录时间戳 04:47，测试 04:47:32 开始，源码修改均早于 04:46 构建 | E1 本轮实测 |
| Release 不含调试减速 | 项目 Debug 配置有 `DEBUG=1`／`SWIFT_ACTIVE_COMPILATION_CONDITIONS = DEBUG`；App target Release 为 `SWIFT_ACTIVE_COMPILATION_CONDITIONS = ""`，且无 `-DDEBUG` | E2 源码／配置 |
| Android `assembleDebug`、数据容器明文扫描 | 未在本轮重跑（容器在工作区外，按约束未访问） | 沿用 Owner E1，本轮未独立验证 |

## 重点评审问题回答

1. **原生契约与安全边界**：`state` 事件在两端均只含 `{id, phase}`（`NativeAudioPlugin.swift:35-38`、`NativeAudioPlugin.java:23-29`），无音频字节、路径、密钥；Web 侧 `stateDetail()` 再做白名单与类型归一（`native-audio.js:8-14`）。`-BishunSlowNativeAudio` 位于 `#if DEBUG` 且需启动参数，Release 配置未定义 `DEBUG`，不构成 Web 可达后门（E2）。需注意 `willResignActive` 会在来电、控制中心、通知中心等短暂失活场景也取消播放（E2/E3）；Pilot 可接受，但应写入边界说明（n2）。
2. **取消语义与竞态**：重复 `cancel()` 本身无害（原生 `stopActive()` 在无活动播放时不发 `cancelled`），但 `play()` 返回后的补偿取消存在 M1 所述 stale callback 风险。快速切换测试只证明旧会话发出 `cancelled` 且新字组显示，未覆盖“切换后立即启动新的 Pilot 音频”；因此“旧回调不影响新会话”尚未被证明（E2/E3）。
3. **测试是否假通过**：5 条用例都有可失败的正向信号（mu started/ended、heng started/cancelled、新字完整字形、未收录警告、安全区 minY 数值），未发现纯靠错误文本缺失或三态兜底通过的断言。无障碍标签 `人，完整字形` 仅由主画布设置（`app.js:458`），不受前一次“木人”队列影响。调试减速只改变 `AVAudioPlayer.rate`，不改变状态机，但使“切后台耗时内能否赶上 1.5s 音频”的结论偏离生产配置（m1）。
4. **安全区**：首页菜单、结果页读音、查询对话框取消三条可达路径均有 minY ≥ 44 的实测（E1）；打印页已加 `viewport-fit=cover` 与控制条安全区（E2）。桌面 `env()` 为 0 时回退 28/20px（E2），未做桌面截图；`preview/` 仅跳转、不改属合理。Web Safari 未实测已如实标为 E4。
5. **原生分享**：`setupSharing({ native })` 隐藏入口并提前返回，是最小的可接受的原生侧规避；`updateSharedQuery()` 对非 HTTP(S) 直接返回（`share.js:20`），Web 分享单测与 UI 测试均覆盖，HTTP(S) 行为不变（E1/E2）。
6. **测试配置与证据等级**：UITest 显式依赖 App、部署目标 15.0/17.0、共享 scheme 已在 diff 中确认（E2）。E1/E2/E3/E4 标注总体克制，Web Safari、Android 设备、真机听感均保留 E4；两处文档证据链问题见 m3、n1。

## 问题清单

### M1（major）旧会话的补偿取消可能误取消新会话

- 位置：`src/platform/audio/native-audio.js:56-69`（尤其 `:66`）；`test/native-audio.test.js:41-49`；原生 `play()` 的 promise 在结束／取消时才 resolve（`NativeAudioPlugin.swift:76-87,102-108`、`NativeAudioPlugin.java:105-110`）。
- 失败场景：旧播放已 `abort()`，但原生的 cancel 回调尚未送达 JS；此时用户已发起新播放。旧 `start()` 的 `await play()` 随后 resolve，`:66` 再发一次 `bridge.cancel()`，停止的是新会话。Web 还会在无会话标识的 `cancelled` 事件上调用 `player.pause()`（`app.js:350-360`），进一步污染新会话。
- 证据：E2——Capacitor 插件 `play` 以 `nativePromise` 暴露，JS promise 由原生 `call.resolve()` 驱动，原生只在结束／`stopActive()`／错误时 resolve；E1——用真实 `NativeAudio` 类加可控 mock bridge 复现调用序列为 `["play","cancel","play","cancel"]`，第二次 cancel 落在新会话之后。现有单测的 mock `play()` 立即 resolve，因此断言 `cancelled===2` 无法覆盖该时序（E2）。实际端发生概率低（需新播放在旧回调送达前启动），本轮未在 XCUITest 中观测到。
- 最小修复：移除 `play()` 返回后的补偿 `cancel()`（原生 `play()` 已先 `stopActive()` 再启动，桥消息按序分发，无需补偿）；若坚持保留，则为每次 `start()` 分配递增 session id，原生 `cancel` 只停止匹配 id，JS 也只在 generation 未变化时补偿。补一条“快速切换后立即播放新 Pilot 音频并断言新会话 `started`／未被 `cancelled`”的 XCUITest。

### m1（minor）取消类 XCUITest 依赖 DEBUG 减速参数

- 位置：`ios/App/AppUITests/AppUITests.swift:9`、`ios/App/App/NativeAudioPlugin.swift:69-74`、`docs/handoffs/20261120-doubao-T-0003.md:14`。
- 问题：生产速率下 1.5s Pilot 音频可能在 `press(.home)`／`activate()` 耗时内自然结束；当前 5 条通过只能证明“debug 0.2 速率下的状态机与取消路径”，不能直接证明生产速率下的时间窗口。
- 证据：E1 日志显示后台用例耗时 23.6s、快速切换 26.3s；E2 源码确认速率差异。
- 最小补证：不加启动参数单独复跑后台／快速切换两条用例一次，并把结果写入交接；或在交接中把“时间窗口内能否中断”明确降为 E4，仅保留状态事件与取消逻辑为 E1。

### m2（minor）Android 未收录 id 不发 `failed` 状态

- 位置：`android/app/src/main/java/net/icomes/bishun/NativeAudioPlugin.java:63-66` 对比 `ios/App/App/NativeAudioPlugin.swift:53-57`。
- 问题：同为“资源不可用失败”，iOS 发 `{phase:"failed"}` 后 reject，Android 直接 reject；两端 `state` 契约不一致。正常 UI 路径由 JS `prepare()` 提前拦截，故未被 XCUITest 覆盖。
- 最小修复：Android 分支在 `call.reject()` 前调用 `emit("failed", id)`，并在单测补一条两端一致性的归一事件断言。

### m3（minor）上一轮“有条件通过”评审文档未归档

- 位置：`docs/reviews/T-0003-owner-response-20261120.md:9,19-27` 与 `docs/reviews/T-0003-independent-audio-review.md`。
- 问题：Owner 回应逐项处理 B1/M1/M2/m1，并声明输入是“有条件通过”；但仓库内链接的前次独立评审结论为“通过”，且没有任何 B1/M1/M2/m1 编号。独立 Reviewer 无法从仓库追溯原始判据（例如“合理暂停状态”的出处）。
- 最小修复：将那份有条件通过评审落盘到 `docs/reviews/` 并在任务卡与 Owner 回应中改链；或注明其只存在于会话记录并摘录关键判据。

### n1（nit）交接中的文档计数已过时

- `docs/handoffs/20261120-doubao-T-0003.md:24` 记“78 份 Markdown”；本轮评审请求文档与本结论落盘后为 80 份，属时序差异而非断链。建议写“当时 78 份”。

### n2（nit）`willResignActive` 的取消范围未写入边界

- 来电、控制中心、通知中心、短暂失焦均会触发取消（E2/E3），比“进入后台”更宽。若不改变实现，应在任务卡“已知约束”写明；若产品要求仅在真正后台暂停，改用 `didEnterBackground` 并重新补验证据。

### n3（nit）后台用例的 UI 状态断言偏弱

- `AppUITests.swift:59-60` 只断言“播放”按钮不存在，允许“继续／重播”。因已有 `原生音频已取消 heng` 正向断言，音频取消结论成立；若后续把“合理暂停态”列为验收项，应显式断言允许的状态集合而非仅排除“播放”。

## 关闭建议

- 本轮不阻止关闭的项：后台重播口径、安全区 Web Safari 未实测（已标 E4）、分享隐藏方案、5 条测试的真实性。
- 关闭前需处理：M1（修复或用户书面豁免并留痕）；建议同时补 m1 的生产速率复跑与 m3 的评审链归档。
- 处理完成后由不同会话的独立 Reviewer 再复核一次，再决定 `in-review → done`。
