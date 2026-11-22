# T-0003 Owner 回应：有条件通过评审的处理记录 — 2026-11-20

- 对象：`210d427` / `df31333` 之后的 Capacitor 原生加密音频 Pilot 修复。
- Owner：Doubao/doubao。
- 性质：**Owner 自述，不是独立评审**。关闭 T-0003 仍需不同于本轮的独立 Reviewer 复审。

## 输入结论

上一轮独立评审结论为“有条件通过”，提出 B1、M1、M2、m1 及测试配置问题。该结论来自会话转述，未在仓库落盘；此处摘录关键判据：B1 验收证据失真（“横”未被真实覆盖）、M1 播放测试假通过（缺可失败信号与取消断言）、M2 安全区只覆盖结果页、m1 原生分享无反馈；后台要求证明“停止／取消”并恢复到合理暂停状态。本记录逐项列出处理结果与证据等级。

## 逐项处理

### B1 验收证据失真 — 已修复

- “横”原测试从未出现。现 `testNativeHengPlaybackIsCancelledByBackground` 通过开启声音、查询“木”并播放，实际触发第一笔“横”的原生音频，断言 `原生音频已开始 heng` 与 `原生音频已取消 heng`（E1，见 xcresult）。
- “mù”测试改为断言 `原生音频已开始 mu` 与 `原生音频已结束 mu`，不再只检查错误文本缺失（E1）。
- 任务卡与交接中“横／取消均已验收”的旧表述已改写为本次实测结论；未测部分明确标注 E4。

### M1 播放测试假通过 — 已修复，但有一处断言口径需复审确认

- 成功信号：5 条用例均有可失败的正向断言（开始／取消／未收录警告／安全区坐标／分享入口不存在）。
- 取消：后台与快速切换都断言 `已取消 heng`；该文本只有在原生 `stopActive()` 真正停止活动播放时才产生，自然播完只会产生 `已结束 heng`（E1）。
- 快速切换：先等待 `已开始 heng`，再打开查询对话框并提交“人木”，断言旧会话 `已取消 heng` 且不出现 `已结束 heng`，并确认新字组“人”的完整字形已显示（E1）。
- 竞态：删除了 `Thread.sleep` 式断言与“三态按钮都算通过”的写法，改为固定无障碍状态位加 `waitForExistence`。
- 可观测机制：原生插件新增 `state` 事件（`started`／`ended`／`cancelled`／`failed`），Web 只呈现 `{id, phase}`，不传递音频字节、密钥或路径。
- 调试减速：`#if DEBUG` 下识别启动参数 `-BishunSlowNativeAudio`，将 `AVAudioPlayer.rate` 设为 0.2，仅用于让 1.5 秒 Pilot 在 UI 自动化中有可中断窗口。Release 构建不包含该分支；不构成 Web 可用的调试后门。
- **偏差披露**：后台用例断言“取消 + 不再是播放中”，未强制要求按钮为“继续”。原因是 1.5 秒动画在 XCUITest 切后台的耗时内可能自然完成，此时界面为“重播”，但 `已取消 heng` 已证明音频被中断而非自然结束。该口径是否满足“恢复到合理暂停状态”应由独立 Reviewer 判定。

### M2 完整安全区 — 已修复（App 实测；Web Safari 未实测）

- `src/web/style.css` 的基础 `.site-header` 与移动端 header 使用 `max(..., env(safe-area-inset-top))`，首页与结果页共用。
- `print/index.html` 加 `viewport-fit=cover`，`src/web/print.css` 的打印控制条加安全区。
- `preview/index.html` 仅为跳转页，不是 App 可达 UI，未改（E2/E3）。
- E1 实测坐标：首页菜单 `minY=62`、结果页读音按钮 `minY=120`、查询对话框取消按钮 `minY=79`；均 ≥ 44。
- 桌面布局：`env()` 为 0 时回退到原 28／20px，未改变桌面间距（E2 源码；未做桌面浏览器截图，E4）。

### m1 原生分享失败 — 已修复

- `setupSharing({ native })` 在原生环境隐藏分享入口并提前返回，不再对 `capacitor://` 调用 `createShareUrl`。
- HTTP(S) Web 分享逻辑不变；`test/preview.test.js` 覆盖原生隐藏与 Web 保留两条路径（E1）。
- UI 测试在结果页菜单断言“分享”不存在（E1）。

### 测试配置与复跑 — 已处理

- UITest target 显式依赖 App target（`PBXTargetDependency` / `PBXContainerItemProxy`）。
- App 部署目标 15.0、UITest 17.0，未为对齐引入 XCTest 链接警告。
- 查询按钮使用精确 `app.buttons["查询"]`；重新查询使用 `label BEGINSWITH '重新查询'` 的任意元素查询。
- 任务卡补充 `ffprobe` 依赖与 fail-closed 说明。
- 复跑说明记录模拟器创建方式与“0 tests 不算通过”。
- 本机 `xcodebuild` 直接运行会触发 `DTServiceHubClient failed to bless service hub`；在 GUI Terminal 会话执行同一命令可正常跑完。属本机工具链会话限制，已写入交接。

## 验证证据（E1）

| 项目 | 结果 |
|---|---|
| `npm test` | 127 / 127 通过 |
| `npm run build` | 成功 |
| `npm run docs:check` | 78 份 Markdown，0 断链 |
| `npm run app:sync` | 成功 |
| `npm run app:audio:check` | PASS，无明文音频／无录音页／密文不可直接解码 |
| iOS XCUITest | 5 条执行，0 失败；`tmp/T0003-xcresult-20261120-044717.xcresult` |
| App 数据容器扫描 | 明文音频文件 0 个 |
| Android `assembleDebug` | BUILD SUCCESSFUL；无设备运行（E4） |

## 仍需独立 Reviewer 处理

1. 复核新增原生 `state` 事件与 `-BishunSlowNativeAudio` 调试分支的安全边界。
2. 判定后台用例“取消但允许重播态”的口径是否可接受。
3. 判定 T-0003 是否可从 `in-review` 置为 `done`；Owner 不自审关闭。
4. Android 设备行为、真机听感与静音开关仍为 E4。
