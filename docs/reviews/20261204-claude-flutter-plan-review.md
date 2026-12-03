# Claude Code 独立评审：Flutter 重写方案 v0.2 + 目录结构评估

- 评审者：Claude Code（`claude` CLI 2.1.316，独立会话，只读模式）
- 评审时间：2026-12-04
- 评审对象：`docs/Flutter重写方案.md`（v0.2）、`docs/仓库结构评估.md`
- 说明：以下为评审输出原文转录，未做事实改动，仅调整了排版层级。**评审者 ≠ 作者**，采纳与否由作者在方案 v0.3 中逐条记录。

---

## 总体判断

（原文后半段，见下方各节；总体结论：格式方向正确，但 5 周排期不现实，“复用原生音频”过于乐观，M1 验收抽样不足，目录方案漏了 Flutter 忽略规则与基线冻结。）

## 1. 二进制 pack 与验收标准

- M1 的“抽 500 字逐字段等价”不够：非整数 path 只有 49 字，随机 500 字很可能覆盖不到 `斃`、`薰`、`鱻`。应改为：
  - 构建时对全部 9,574 条记录、全部 path opcode、全部 median 点做可逆或容差等价；
  - 固定纳入上述反例；
  - P95 测试明确目标手机、冷／热读、随机字符、解压后对象构造和缓存状态，不能只在桌面 Dart VM 测量。
- （评审未反对的）方案 E 收益：pack 相对“JSON + 单 pack + deflate”只约省 1.9 MB，却要重写渲染、播放、教材、存储和原生桥。当前没有启动耗时、翻字卡顿、低端机内存或 AssetManifest 构建时间的基线；也可以先验证“压缩 JSON 包＋按需解压”能否解决主要问题。
- Dart 读取 API 描述不准确：`RandomAccessFile.read(offset, length)` 不是这样调用的；通常需 `setPosition` 后 `read(length)`。共享同一个句柄并并发 prefetch 时，定位与读取不是原子操作，应使用独立句柄、串行化或 `File.openRead(start, end)`。
- LRU 200 字约 0.3 MB 只是载荷估算：Dart 对象、Path、point list 和缓存开销未计入；115 KB idx 若解析成 `Map` 也会明显膨胀，需分别报告 ByteData 索引和对象堆。
- M2 的“无 1px 级抖动”没有定义：应给出视口、设备像素比、比较方法和允许误差。`PathMetric` 只提供中心线进度，不提供笔锋宽度、压力或轮廓；当前数据没有压力维度，“沿 medians 推进形成笔锋”仍需原型验证。
- 非字形文件不是 2 个，而是 4 个：`manifest.json`、`checksums.json`、`ARPHICPL.TXT`、`SOURCE.txt`；后两者是许可和来源说明。M1 的“2 个元数据文件”及跳过规则应修正，许可文件必须随新包保留。
- 教材体积数字不对：当前 `public/textbooks` 有 22 个文件、共 2,781,367 字节；但 `textbookBooks` 实际引用的是 12 个当前版本、1,680,168 字节，其余 10 个是旧 hash 版本。既不是“22 个 JSON 共 0.7 MB”，也不应把旧文件带进 Flutter assets。
- Unicode 测试要用码位而非 UTF-16 code unit：当前 9,574 字没有扩展 B 区字符，但未来缺字中有 astral 字符；Dart 二分索引、查询截断和历史去重都应使用 rune，保留现有 `Array.from` 语义。

## 2. 里程碑排期

- 第 1–3 周尚可，第 4 周开始叠加：教材 12 册完整导航、31 条原生音频及 MethodChannel、iPad 分栏和多任务布局。
- “350 项任务完整遍历”只覆盖任务数，不覆盖 `tools/check-textbooks.mjs` 已有的 3,157 条会认、2,500 条会写、2,162 条词语，也不验证跨册同名任务、词语表和失败路径。
- 第 5 周是日历上最不可控的一周：两套 widget、关联域名、扩展签名、release 双端、隐私材料和商店提审没有缓冲。若 5 周是硬约束，建议至少延后 Android/iOS widget 或完整教材结构；若功能全保留，按 6–8 周且不含商店审核等待规划更现实。

## 3. “行为单源”应从散文规范改成可执行契约

建议三层结构：

1. `docs/spec/app-behavior.md` 只描述共同行为和 App 特性开关；
2. 从现有 `PlaybackController` 和 Web 测试生成语言中立的场景 trace（查询、切字、暂停、续播、连续播放、音频失败、过期回调）；
3. Node 与 Dart 测试都消费同一组输入和期望状态，CI 同时运行。

现有 `test/playback.test.js` 已有速度、重复字、旧加载、缺名、连续播放等基础，但还需覆盖快速输入、媒体失败、资源失败、后台恢复和动画超时。`src/playback/hanzi-animation.js` 的 10 秒动画超时、`controller.js` 的组间/笔间等待、错误后跳过后续缺字等，都不能只写“逻辑照搬”。

迁移清单也应修正：当前入口是 `index.html → src/web/app.js`；`src/main.js`（554 行）属于 `legacy/index.html` 的旧版页面。真正需要梳理的是 history、preferences、share、textbook-picker、canvas-swipe、drawer、character-info、capability-overlays 和音频通道，而不是按行数迁移 `main.js`。

还有一个现实基线问题：评审时当前 `dist-app` 的主包是 `main-CS0G_RBh.js`，Android 同步目录仍是 `main-Dtsf-cZH.js`；后者含生字本和读音标记，前者默认不含。说明 Android 是旧 Web bundle，而音频密文已是新的 31 条。**不能直接把当前 Android 同步包当作行为基准。** 应先固定工作树基线，并补 dist／iOS／Android 的 HTML、manifest 和哈希一致性检查。

## 4. 目录结构与 Git 忽略

- 当前 `.gitignore` 没有覆盖 `app/.dart_tool/`、`app/build/`、`app/assets/pack/`、`app/ios/Pods/`、Flutter ephemeral／generated 文件。`git check-ignore` 对这些假设路径均无命中。因此 A2 只有“目录归属表”不够，应在 `flutter create app` 前加入明确规则，否则第一次 `git status` 就可能混入大量构建产物。
- 新旧工程并存还需注意：两端当前 applicationId／bundle ID 都是 `com.forceorigin.bishun`；Android namespace 还是 `net.icomes.bishun`，不能套用 Flutter 模板时误改；相同 ID 的新旧 App 通常不能同时安装在同一设备上，无法方便并排对照。若使用 dev suffix 做共存，必须单独处理 widget、App Group、deep link 和音频配置，release 再切回正式 ID。
- `public/README.md` 可能被 Vite 复制进发布包：A4 若直接放在 `public/`，该说明通常会成为站点静态文件。可放在 `tools/`、`docs/` 或构建配置中。
- A5 不是简单移走 207 MB：`tools/proofread-textbooks.py` 硬编码 `refs/`，`docs/教材字表校对结果.md` 等相对链接也会失效。若修改 `sourceHashes` 中的 refs 路径，还会改变 corrections 文件哈希并要求重新生成教材资源。被忽略的 PDF 没有 Git 副本，移到外部目录前应校验并备份。
- A1 的“无风险”不成立：`tmp/` 虽被 ignore，但可能含唯一的 xcresult、失败日志或交接证据。删除前应按交接文档和最近任务卡保留产物，并确认没有正在运行的测试。

## 5. 旧数据迁移与版本号

- `shared_preferences` 不会自动读取 WebView localStorage。当前至少有：历史（`src/web/history.js`，最多 10 条）、偏好（`src/web/preferences.js`）、上次教材位置（`src/web/textbook-picker.js`）、旧生字本（`src/web/saved-queries.js`）。
- 如果只面向全新安装，可以明确写“不迁移”；若覆盖已有 TestFlight／真机版本，则必须定义迁移、重复执行保护、失败回退和升级测试。不展示生字本不等于其旧数据已经迁移或清除。
- 版本号目前 iOS／Android 都是 `1.0 (1)`。若已经上传过任何构建，Flutter 必须递增 build／versionCode；若从未上传，也应把版本规则纳入发布清单。

## 6. 原生音频：重写桥接、复用核心

“复用 `SecureAudio.swift/.kt`”过于乐观：

- `NativeAudioPlugin.swift` 直接依赖 Capacitor `CAPPlugin`；
- Android `NativeAudioPlugin.java` 使用 `@CapacitorPlugin`，还涉及 JNI、CMakeLists、NDK、ABI 和 R8／ProGuard；
- `tools/app-audio/prepare.mjs` 把密文和密钥源硬编码写入根 `ios/`、`android/`；
- `tools/app-audio/check-package.mjs` 也只检查旧工程路径，且 archive 模式不覆盖最终 `.aab`。

建议把 AES-GCM 解密和播放核心与 Capacitor 插件拆开，Flutter 侧只暴露 `prepare/play/cancel`，不要让解密字节穿过 MethodChannel。构建脚本参数化平台目录，发布检查扩展到 `app/ios`、`app/android`、Flutter assets、IPA 和 AAB，并验证 release 混淆包、音频中断、后台暂停及过期回调不会操作新会话。

## 7. 深链与 widget 的外部配置

`app_links` 不会自动完成：

- iOS associated domains entitlement 和 AASA 托管；
- Android App Links `autoVerify`、`assetlinks.json` 和签名证书指纹；
- 自定义 scheme 的 `CFBundleURLTypes`／intent-filter；
- 冷启动、暖启动、重复 `q`、非法 `q` 和多字查询路由。

若 universal link 复用公开网站域名，“审核期不部署公开网页版”必须保证 association 文件仍可访问，或明确只使用自定义 scheme。

iOS widget 还需独立 extension target、bundle ID、签名和 App Group；Android 需要 provider／receiver、PendingIntent 唯一 request code 和厂商桌面测试。Widget 与主 App 的“每日一字”选择算法、日期／时区变化和离线数据来源也应一致。

## 8. 商店风险应早于 M4 决策

`docs/reviews/20261203-store-readiness.md` 已列出的实质未闭环项：儿童受众定性与隐私政策、教材单元／课文结构的版权处置、“全库未全部教学审定”的宣传口径、PrivacyInfo.xcprivacy、Data safety、截图和元数据、release 签名、16KB、AAB 与真机回归。

尤其是教材版权：如果最终决定移除单元、课文或“语文园地”结构，M4 的数据模型和导航都要返工，所以该决策应早于第 4 周。

此外，Flutter 版删掉了屏幕练习和打印，而旧 review 的 4.2 举证与录屏正依赖 Pencil 练习与 A4 打印。因此方案里“四条足以支撑 review notes”目前没有证据，旧录屏和截图清单也不能直接复用。Widget、iPad 分栏、离线和加密音频是否足够，需按新功能集合重新评审。

## 9. 其他小问题

- M2 的“10 个代表字截图”不能证明 9,574 字视觉等价，只能用于确定笔锋方向；应补全量几何往返与更多边界字。
- 5 周与包体数字目前都是 E3，在没有实际 Flutter release 包、ABI 拆分和真机数据前，IPA 25–30 MB、AAB 15–20 MB、首启 200 ms 都不应写成承诺。
- ARB 自动生成并非简单提取词典：`src/web/i18n.js` 含动态命名音频消息和有序短语替换，生成器需要显式消息及 placeholder 规则，并做简繁切换快照测试。
- 审核期不部署公开 Web，与 approved 产品约束需要正式对齐：`docs/product/capacitor-app.md` 仍写“保持现有 Web 根路径和子路径部署”。本次 Flutter 范围、widget、iPad 和审核期 Web 策略应回写 approved 产品文档或 ADR，不能只停留在未跟踪方案中。

## 10. 评审者保留的意见

1. Flutter 重写的必要性尚未被性能证据证明。
2. 10 个代表字截图不能证明全库视觉等价。
3. 5 周与包体数字都是 E3，不应写成承诺。
4. 若没有已发布用户，旧数据迁移可以明确砍掉；但应用 ID、签名和商店记录不能另起一套。
5. 教材版权和儿童向问题需要产品／法律决策；决策未记录前，将其写成“上架风险已解决”同样没有依据。
