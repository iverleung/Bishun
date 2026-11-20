# T-0003 独立复审请求 — 2026-11-20

> 用途：交给与实现者不同的独立 Reviewer 使用的评审 prompt。本文不是评审结论。

你是 Bishun 项目的**独立 Reviewer**，与本次实现者 Doubao 不是同一执行方。本次只读评审，不修改文件、不提交、不推送、不部署。

**项目目录**：`/Users/iver/Developer/Garage/Bishun`

## 评审对象

- 提交：`baf90ca fix(app): verify native audio cancellation and safe areas`
- 基线：`df31333 docs(handoff): record iOS native pilot verification`
- 任务卡：`docs/tasks/T-0003-capacitor-audio-pilot.md`（状态必须保持 `in-review`）
- 交接：`docs/handoffs/20261120-doubao-T-0003.md`
- Owner 处理记录：`docs/reviews/T-0003-owner-response-20261120.md`
- 前次独立评审：`docs/reviews/T-0003-independent-audio-review.md`
- ADR：`docs/adr/ADR-0001-capacitor-native-audio.md`
- 产品范围：`docs/product/capacitor-app.md`

**先阅读**：`AGENTS.md`、上述任务卡／交接／Owner 记录／ADR／产品文档，以及 `git show baf90ca --stat` 与相关源码 diff。

## 本轮改动范围

- 原生插件新增 `state` 事件：`started`／`ended`／`cancelled`／`failed`，只含 `{id, phase}`。
- iOS 在 `willResignActive`、Android 在 `handleOnPause` 停止活动播放并发 `cancelled`。
- Web 增加两个固定 `role="status"` 状态位；取消事件同时暂停控制器。
- 查询对话框打开时显式 `player.stopAudio()`。
- 原生适配器在 `play()` 返回后若信号已中止，再补一次 `cancel()`。
- `#if DEBUG` 且启动参数 `-BishunSlowNativeAudio` 时播放速率设为 0.2，用于 UI 自动化争取中断窗口。
- 基础 header 与打印控制条使用 `env(safe-area-inset-top)`；打印页启用 `viewport-fit=cover`。
- 原生环境隐藏 Web 分享入口。
- UITest target 显式依赖 App；重写 5 条 XCUITest。

## 重点评审问题

### 1. 原生契约与安全边界

- `state` 事件是否只暴露资源 ID 与阶段，不含音频字节、密钥、路径或可被 Web 利用的调试后门？
- `-BishunSlowNativeAudio` 是否确实只在 DEBUG 生效、Release 不包含？是否会掩盖真实播放行为？
- `willResignActive`／`handleOnPause` 取消是否会导致正常切换前后台、来电、控制中心等场景出现非预期中断？

### 2. 取消语义与竞态

- `stopAudio()` + `audio.cancel()` + `play()` 返回后的补偿 `cancel()` 是否存在重复取消、误取消新会话或旧回调污染新会话？
- 快速“木人→人木”是否真能证明旧会话已取消、旧回调不影响新会话？
- 后台用例只断言“已取消 + 不是播放中”，允许动画自然完成后的“重播”态。请判定这是否满足原评审要求的“合理暂停状态”，还是应视为未关闭的 major。

### 3. 测试是否仍可能假通过

- 5 条 XCUITest 的断言是否都有可失败的正向信号？
- 是否存在元素类型、无障碍快照、对话框遮挡导致断言偶然通过的情况？
- 测试依赖 `-BishunSlowNativeAudio` 是否使结论偏离生产配置？若是，需要怎样的补证？

### 4. 安全区

- `env(safe-area-inset-top)` 是否覆盖首页、结果页、查询对话框、打印页的实际可达路径？
- 桌面 `env=0` 时是否保持原布局？`preview/` 未改是否合理（该页仅跳转）？
- 当前只有 App 模拟器坐标实测，Web Safari 未实测，交接是否如实标注？

### 5. 原生分享

- 原生环境隐藏分享入口是否是最小且可接受的方案？HTTP(S) Web 分享是否完全不受影响？

### 6. 测试配置与证据等级

- UITest 显式依赖、部署目标 15.0／17.0、共享 scheme 是否可独立复跑？
- 交接中的 E1／E2／E3／E4 标注是否有过度声明？
- “5 条 XCUITest 通过”是否与最终源码、同步后的 App 资源一致？

## 可执行只读验证

```bash
npm test
npm run build
npm run docs:check
PATH=/opt/homebrew/bin:$PATH npm run app:audio:check
git diff --check
```

XCUITest 复跑说明：

- 本机直接 `xcodebuild` 可能报 `DTServiceHubClient failed to bless service hub`，需在 GUI Terminal 会话执行。
- 必须核对实际 `Executed N tests`，0 tests 不算通过。
- 已记录结果：`tmp/T0003-xcresult-20261120-044717.xcresult`，5 条执行、0 失败。
- 不要执行 `app:sync` 之外的资源重建；不要重新生成音频密钥。

## 安全边界

- 不读取或输出任何 `.env`、密钥源、`NativeAudioKey`、密文或环境变量。
- 不修改原生插件，不扩展全量音频，不删除模拟器／测试结果／用户文件。
- 不推送、不部署。

## 请返回

1. 结论：通过 / 有条件通过 / 不通过。
2. 按 blocker／major／minor／nit 列出问题，每项含文件与行号、失败场景、证据、最小修复建议。
3. 区分 E1 实测、E2 文档／源码、E3 推断、E4 未验证。
4. 明确回答：后台“取消但允许重播”的口径是否可接受；是否仍有阻止关闭 T-0003 的问题。
5. 结论落盘到 `docs/reviews/`，Reviewer 填写 `Doubao/<实际模型>` 以外的独立身份。
