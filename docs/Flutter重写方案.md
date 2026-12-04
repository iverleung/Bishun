# Bishun Flutter 重写方案与计划

- 状态：**v0.5（四项产品决策已定；结构隔离已由 T-0024 落地并提交 `efdff51`/`3a0ef0b`；尚未编写 Flutter 代码）**
- 更新：2026-12-04
- 依据：`docs/product/capacitor-app.md`（approved）、README 现行行为、`dist-app` 实测产物、`docs/reviews/20261203-store-readiness.md`、`docs/仓库结构评估.md`、`docs/reviews/20261204-claude-flutter-plan-review.md`
- 证据等级：**E1 已实测 / E2 文档或源码 / E3 推断 / E4 未验证**

---

## 0. 范围（已确认）

**保留**
查字（1–20 字，保留词序与重复字）、历史、大字画布、笔顺动画、上一笔/下一笔、前后字、三档速度、声音开关、连续播放、暂停与中断规则、字典拼音候选（仅文字、多音并列）、31 条笔画名称语音（原生加密）、教材 12 册（册次/单元/课文/语文园地、会认/会写、词语表）、设置、简体/繁体、分享深链（`#q=`）。

**新增（本次确认）**
1. **每日一字桌面小组件**（iOS WidgetKit + Android AppWidget），点击可直达该字。
2. **iPad 分栏布局**（字表/教材列表与画布并排，适配 iPadOS 多任务窗口尺寸）。

**不做**
屏幕练习（描红/背临）、打印练习纸、拼音点读、生字本、收藏、录音页、麦克风。

**数据接口预留、实现不写**：拼音点读音频、生字本存储、练习判定。

---

## 1. 三条底板原则

1. **数据管线单源**：Node 仍是唯一数据产地（沿用 `tools/*.mjs` 的现有门禁与校验），Flutter 只消费构建产物。**不写第二套 Dart 校验脚本**。
2. **行为规范单源**：`docs/spec/app-behavior.md` 写死播放取消规则、中断语义、拼音缺失显示规则，Web 与 App 都据此实现。
3. **App 是 Web 的子集**：App 不新增内容逻辑，只新增平台能力（小组件、深链、iPad 分栏）。

---

## 2. 大量小文件：一期直接做二进制 pack

### 2.1 问题与实测（E1）

| 指标 | 数值 |
|---|---|
| 目录内文件数 | **9,578**＝9,574 条字形记录 + **4 个非字形文件**（`manifest.json`、`checksums.json`、`ARPHICPL.TXT`、`SOURCE.txt`，后两者是许可与来源说明，**必须随新包保留**） |
| 单文件均长 | 3.37 KB |
| 总字节 | **30.8 MB**（有效记录）/ 31.5 MB（含非字形文件） |
| 磁盘占用 | **47 MB**（约 15 MB 为 4 KB 块尾浪费） |
| 字段构成 | `strokes`（SVG path 字符串）+ `medians`（中线点列，动画必需）+ `radStrokes` |

**危害**：Flutter 每个 asset 都要进 `AssetManifest`，近万条目拖慢构建；运行时“开文件 + 解析 3 KB JSON + 提取 path”无法预热，翻字有毛刺；Android `AssetManager` 近万条目在低端机上最容易出问题（E3）。

### 2.2 编码实测（E1，已用临时脚本对全量 9,574 字真实测算）

| 方案 | 体积 | 相对 JSON |
|---|---|---|
| JSON 记录 + 单 pack + deflate | 12.3 MB | 39% |
| **二进制指令流 + 索引（一期选定）** | **10.4 MB** | **34%** |
| （二进制裸体积，未压缩） | 14.1 MB | 46% |

二进制之所以省：`strokes` 文本 `M 299 633 Q 341 709 …` 每个命令占 10–14 字节，二进制是 `opcode u8 + int16 坐标`＝5 字节；`medians` 从 `[[349,802],[415,752]]` 变 4 字节/点。**一期收益不只是省的 2 MB，而是省掉运行时的 path 字符串解析。**

### 2.3 格式定义（小端，v1）

```
glyphs.idx（≈115 KB，启动全量入内存）
  头部: magic 'BIX2' | version u16 | count u32
  条目: 9,574 × { codepoint u32, offset u32, length u32 }

glyphs.pack（≈10.4 MB，按需随机读）
  每条记录（逐条 deflate 压缩）:
    u16 strokeCount | u16 medianCount
    strokes:  strokeCount × { u16 opCount, ops[opCount] }
              op = u8（0=Z, 1=M, 2=L, 3=Q, 4=C）+ int16 坐标（1/4 源单位定点）
    medians:  medianCount × { u16 pointCount, points[pointCount][2] int16 }
```

**取舍说明**
- 坐标用 **1/4 源单位定点**：`v_enc = floor(4 × v_src + 0.5)`，int16。**实测值域不是 `[0, 1024]`**（E1，全量 9,574 字）：stroke 路径范围 `[-119, 1023]`，medians 范围 `[-96, 1014]`；编码后为 `[-476, 4092]`，仍在 int16 内。这样 `.25/.5/.75` 全部精确，不额外占字节——实测 stroke 有 **70 个 `.5` 值**、medians 有 **46 个非整数**，都不触发取整。
- **取整口径必须写死为「半数向 +∞」**（`floor(x + 0.5)`）。JS `Math.round(-1.5)` 得 `-1`，Dart `(-1.5).round()` 得 `-2`，两者在半格处相反；若打包脚本与读端校验各用一个，遇到负数 tie 会静默判成"超差"。当前 6,494,878 个坐标中**没有**负半格 tie，换口径不改变产物字节，但规则必须两端一致。
- 全量实测（E1）：坐标共 **6,494,878 个**，其中 **9,572 字完全无损**；仅 `斃`、`瀉` 共 **4 个值**需要取整，最大偏差 **0.111111 源单位**（< 半个编码步长 0.125）。打包期校验：① 编码值域按实测边界留余量，断言 `|v_src| ≤ 1200`（编码后 `|v_enc| ≤ 4800`，远离 int16 上下限）；② 偏差无条件先算再比较，`|v_src − v_enc/4| > 0.125` 即失败退出（不允许"量化相等就跳过容差检查"）；③ 偏差在容差内但不等于量化预期同样判失败；④ 报告最大偏差、实测边界与 4 个被取整值，不静默跳过。
- `radStrokes` **v1 不为它预留字段**（当前 UI 未使用部首笔顺标记；实测覆盖 9,018/9,574 字）。理由：预留会让每条记录固定多 2 字节 × 9,574，而二期启用时改的是格式版本号，读端按 `version` 分支的成本远低于长期占位。
- **体积口径统一按 MiB/KiB**（1 MiB = 1,048,576 B）：pack 10,895,287 B = **10.39 MiB**，上限 10.6 MiB；idx 114,898 B = **112.2 KiB**，上限 120 KiB。若按十进制 MB 解读，当前 pack 会超出约 295 KB——两种读法结论相反，故此处写死二进制口径。
- 不做曲线展平：保留 `Q/C` 原命令，渲染用 `Path.quadraticBezierTo/cubicTo`，视觉最接近现状。

### 2.4 读取路径

1. 首启：`assets/pack/glyphs.pack` 复制到沙盒 `Documents/pack/`（10.39 MiB），校验 sha256 后写标记；此后直接随机读。**标记只证明"上次安装成功且校验通过"，不证明"此刻沙盒内容与 assets 逐字节一致"，因此每次启动不重算 10.4 MiB 哈希**，只做版本匹配与长度检查——把哈希放到每次冷启动会抵掉本条的性能目的。若将来开启 `UIFileSharingEnabled` 之类文件共享、把目录移出应用私有区，或需要防篡改/云备份恢复校验，该前提必须重评。
2. 取字：`idx` 以 `ByteData` 常驻（**不解析成 `Map`**）→ 按码位（rune）二分 → 用 `File.openRead(start, end)` 或独立句柄 `setPosition` + `read(length)` 取值（**共享同一句柄并发读不安全，定位与读取非原子**）→ `zlib.decode` → 反序列化 → 缓存。
3. 内存：`idx` 常驻 115 KB；LRU 200 字。**载荷约 0.3 MB，但 Dart 对象 / `Path` / 点列的实际堆占用要单独实测报告**，不作承诺。
4. 教材按册按需加载，不套 pack：`public/textbooks` 现有 22 个文件共 2,781,367 字节，但运行时 `textbookBooks` 只引用 **12 个当前版本（1,680,168 字节）**，其余 10 个是旧 hash 版本——**只打包当前 12 个**，旧版本不入 assets。音频 31 个 `.bin` 保持“单文件 + 原生解密”。

**首启耗时实测（替代原 E3 的 ≈200 ms）**：iPad（iPad13,4 / iPadOS 26.7.3）release 全新安装首启 **112 / 144 / 221 ms**（三次装机），复用沙盒 **13 ms**；MI8（Android 10 / API 29）release 首启 **521 ms**、复用 **45 ms**，同机 debug 首启 1662 ms、复用 413 ms。打开索引 release 下 0–3 ms（debug 8–76 ms）。

**取字四段实测（release，冷读 1 次 + 热读 4 次取中位数；单位 µs）**：

| 段 | MI8 冷读 | MI8 热读 | iPad 冷读 | iPad 热读 |
| --- | --- | --- | --- | --- |
| 定位 | 84 | 85 | 22 | 20 |
| 读文件 | 140 | 86 | 34 | 48 |
| 解压 | 110 | 23 | 50 | 14 |
| 构造 | 26 | 23 | 5 | 4 |

合计冷读约 **0.36 ms**、热读约 **0.22 ms**。四段同处 10¹–10² µs 量级：冷读最大项是**读文件 140 µs**、解压 110 µs 紧随；热读最大项也是读文件 86 µs，解压与构造均为 23 µs。

据此的结论只到这一步：**单字随机读在当前样本下没有出现某一项独占的瓶颈，暂无证据表明引入流式分块读能换来可观收益**，列为暂缓而非已证不需要。原生哈希发生在安装/复用判定路径（`pack_store.dart`），与这四段不是同一决策点，不能用取字耗时推断其必要性——要评价它需要分解首启 521 ms 里的 rootBundle 读取、复制、回读、SHA-256 与 marker 写入。

样本边界：MI8 单机、单字、release、冷读仅 1 次，不代表大记录、全量扫描、连续切字或 iOS 目标机。iPad 两列是早期版本的两次单点采样（非中位数），只作量级参照，且其分布与 MI8 相反（解压 50 µs 最大），恰好说明不能把单机瓶颈结论跨平台推广。单次采样亦不可用（MI8 debug 上曾出现一次 `setPosition` 的 await 恢复被推迟 452 ms 的离群，会被误记成 IO 耗时）。

同一个 iPad debug 包由 Xcode 或 `flutter run` 启动时首启达 **41910 ms**——iOS 14+ 的 debug 包只能由 Flutter tooling / Xcode 启动，必然附带调试器与 debug JIT，**该数字属于工具链开销，不代表产品性能；iOS 真机性能验收一律取 release/profile 构建**。

**预计包体**：pack 10.4 + 教材 0.7 + 音频 0.3 + Flutter 引擎（iOS 约 10 MB，Android 按 ABI 拆）→ IPA 约 25–30 MB，AAB 下载体积约 15–20 MB（E3）。对比现状 54 MB。

---

## 3. 工程结构（配合 `docs/仓库结构评估.md` 阶段 A）

```
app/                                   # 新 Flutter 工程（阶段 A 已划归，平台工程为 app/ios、app/android）
├── lib/
│   ├── main.dart
│   ├── data/ pack_reader.dart  glyph.dart  glyph_cache.dart  pinyin_store.dart  textbooks.dart
│   ├── render/ stroke_geometry.dart  stroke_painter.dart  player.dart  playback_rules.dart
│   ├── platform/ secure_audio.dart   # MethodChannel → 复用现有 SecureAudio.swift/.kt
│   ├── ui/ home_page.dart  search_sheet.dart  toolbar.dart  textbook_nav.dart  settings_page.dart  about_page.dart
│   ├── ui/tablet/ split_layout.dart   # iPad 分栏
│   └── l10n/ app_zh.arb  app_zh_Hant.arb   # 由 Node 生成，不手写
├── widget/                          # 每日一字：WidgetKit(Swift) + AppWidget(Kotlin) 原生实现
├── assets/pack/                     # 构建产物，忽略
└── tool/verify_pack.dart
web/tools/app-pack/                  # Node 打包脚本（唯一数据出口；阶段 B 前在 tools/）
docs/spec/app-behavior.md            # 行为规范单源
```

| 事项 | 选择 | 理由 |
|---|---|---|
| 笔画渲染 | 自写 `CustomPainter` | 纯 Dart，无第三方 |
| 状态 | `ChangeNotifier` + `ValueNotifier` | 页面级状态够用 |
| 偏好 | `shared_preferences` | 对齐现有 localStorage 语义 |
| i18n | `flutter_localizations` + ARB | ARB 由 Node 生成，与 Web 同源 |
| 音频 | **重写桥接、复用核心**（见下） | 不能直接复用 Capacitor 插件类 |
| 深链 | `app_links` | universal link / App Links + 自定义 scheme 兜底 |
| 小组件 | `home_widget` 做数据桥 + 原生写 UI | 桥接省事，UI 必须原生（WidgetKit / Glance） |
| 路由 | 手写 Navigator 2.0 | 页面 6–8 个，不引 go_router |

**前置条件（必须先做，否则第一天就脏）**

1. **先补 `.gitignore` 再 `flutter create`**：`app/.dart_tool/`、`app/build/`、`app/assets/pack/`、`app/ios/Pods/`、`.symlinks/`、嵌套 `.cxx/` 与签名材料已由 T-0024 补进根 `.gitignore`（合成路径探针命中）；`flutter create` 后必须对真实工程复测正反例，并检查模板自带的 `app/android/.gitignore` 是否额外忽略 wrapper jar。
2. **原生音频不能“直接复用”**：`NativeAudioPlugin.swift/.java` 直接依赖 `CAPPlugin/@CapacitorPlugin`，Android 侧还牵 `JNI + CMakeLists + NDK + R8`。正确做法是**把 AES-GCM 解密与播放核心从 Capacitor 插件里剥出来**，Flutter 只暴露 `prepare/play/cancel` 三个方法，**解密后的字节不穿过 MethodChannel**。
3. **构建脚本路径参数化**：`tools/app-audio/prepare.mjs` 与 `check-package.mjs` 目前硬编码根 `ios/`、`android/`，且 archive 模式不覆盖最终 `.aab`；需支持 `app/ios`、`app/android` 与 IPA/AAB 校验。
4. **应用 ID 与并存**：两端现均为 `com.forceorigin.bishun`（Android namespace 仍是 `net.icomes.bishun`，套模板时不可误改）。新旧同 ID 不能同机共存，若要并排对照需用 dev suffix——但 suffix 会牵动 widget App Group、deep link 与音频配置，release 必须切回正式 ID。

**渲染要点**：`strokes` 直接构造 `Path`；笔锋 = clip 到笔画轮廓 + 沿 `medians` 用 `PathMetric` 推进；米字格/田字格、轮廓、缩放全为常量表 + CustomPainter，不引图片资源。**注意**：`PathMetric` 只给中心线进度，不提供笔锋宽度或压力，现有数据也没有压力维度——“沿 medians 推进出笔锋”必须先做一个字原型验证，不能当成已知可行。

---

## 4. 模块迁移映射

| 现有 | 行数（E1） | 新 | 性质 |
|---|---|---|---|
| `src/web/app.js` | 724 | `ui/home_page.dart` + `toolbar.dart` | 重写 |
| `src/playback/controller.js` | 292 | `render/player.dart` + `playback_rules.dart` | **逻辑照搬** |
| `src/engine/recognition/v2.js` | 215 | — | 不做 |
| `src/web/print.js` | 227 | — | 不做 |
| `src/web/i18n.js` | 209 | ARB 生成器 | 构建期生成 |
| `src/data/*.js` | 846 | `data/*.dart` | 重写（读 pack） |
| `src/main.js` | 554 | — | **属 `legacy/index.html` 旧版页面，不迁移**（评审修正） |
| `src/style.css` | 624 | Flutter 主题常量 | 重写 |
| `src/recorder/*` | 779 | — | 不做 |

真正需要逐项梳理的是这些能力域（不是按行数搬文件）：history、preferences、share、textbook-picker、canvas-swipe、drawer、character-info、capability-overlays、音频通道。

**行为单源要落成可执行契约，而不是散文规范**（评审采纳）

1. `docs/spec/app-behavior.md` 只描述共同行为与 App 特性开关；
2. 从现有 `PlaybackController` 与 Web 测试生成**语言中立的场景 trace**：查询、切字、暂停、续播、连续播放、音频失败、资源失败、快速输入、后台恢复、动画超时、过期回调；
3. Node 与 Dart 测试消费同一组输入与期望状态，CI 同时跑。

必须写进 trace 的具体常量：`src/playback/hanzi-animation.js` 的 **10 秒动画超时**、`controller.js` 的组间/笔间等待、错误后跳过后续缺字的规则。只写“逻辑照搬”等于没写。

---

## 5. 里程碑与验收（**7–8 周，含 M0 的 0.5 周**，E3 估算；已按评审从 5 周延长）

> 评审判断：5 周里第 5 周必然失控（两套 widget + 关联域名 + 扩展签名 + 双端 release + 材料）。功能全保留时按 7–8 周排（M0 0.5 + M1 1 + M2 1.5–2 + M3 1 + M4 1.5 + M5 1.5–2），且**不含商店审核等待**。

### M0（0.5 周）基线冻结与结构止血
- 产出：① 固定工作树基线（当前 `dist-app` 主包 `main-CS0G_RBh.js` 与 Android 同步目录 `main-Dtsf-cZH.js` **不一致**，Android 是旧 bundle，不能当行为基准）；② T-0024 已落地 `.gitignore`（`app/` 生成态、Pods、`.symlinks`、嵌套 `.cxx` 与签名材料）与阶段 A 其余项，M0 只需复核遗留项（独立评审 R1 的 `--refs-dir` 全链路修复）；③ 复核后把基线提交哈希写进任务卡。
- 验收：① dist / iOS / Android 三处的 HTML、manifest、资源哈希一致性检查脚本可跑并输出差异清单；② `git check-ignore` 对 `app/.dart_tool`、`app/build`、`app/assets/pack`、`app/ios/Pods` 全部命中；③ 基线提交哈希与产物哈希记录在任务卡。

### M1（1 周）二进制 pack 管线
- 产出：`web/tools/app-pack/build-pack.mjs`（阶段 B 前为 `tools/app-pack/`）生成 `glyphs.pack/.idx`；`app/` 骨架可读字；`app/tool/verify_pack.dart`。
- 验收（机器可判）：① 9,574 条全部入包，4 个非字形文件按 schema 跳过并**把许可文件 `ARPHICPL.TXT`/`SOURCE.txt` 随包保留**；② pack ≤ 10.6 MB、idx ≤ 120 KB；③ **全量 9,574 条逐字段往返等价**：解码值必须与“量化后的预期记录”逐字段完全相等（opcode、点数、每个坐标），不做抽样；原始 JSON 与解码值的比较另设容差 `|Δ| ≤ 0.125 源单位`，并输出偏差清单。④ 量化报告须含全库统计（值数、偏差为 0 的比例、最大偏差、被取整清单），`斃`/`瀉` 的 4 个值必须出现；**解码后的坐标值**若不等于 `round(4v)/4` 即失败（该断言针对量化预期，不要求原始 JSON 值本身等于量化值）。⑤ 性能在真机测（目标机 iPhone 12 级 + 中端 Android），报告冷读/热读/解压/对象构造四段耗时。

### M2（1.5–2 周）渲染核心
- 产出：笔画渲染、单字动画、笔锋观感。
- 验收：① 先出 3 字（永 / 赢 / 鬱）粗版定方向；② 定稿后 10 代表字与 Web 并排比对，由你判定；③ **抖动判定要写清视口、DPR、比对方法与允许误差**（例如 440px 画布 @3x，允许 1 物理像素）；④ 补全量几何往返与更多边界字，10 字截图只是方向确认，不是等价证明。

### M3（1 周）播放规则 + 查字外壳
- 产出：逐笔/整字/连续播放、上一笔/下一笔、前后字、暂停与中断、搜索面板、历史、多字组、设置、简繁（ARB 生成器）。
- 验收：① 场景 trace 全部通过（Node 与 Dart 各跑一遍，结果一致）；② 连续播放 20 字不崩、返回不残留计时器；③ 切字 20 次无过期回调改新会话；④ 简繁切换快照测试通过；⑤ 飞行模式全流程可走。

### M4（1.5 周）教材 12 册 + 原生音频 + iPad 分栏
- 产出：册次/单元/课文/语文园地导航、会认/会写、词语表、点字定位；31 条音频原生播放（重写桥接）；iPad 分栏。
- 验收：① 不只“350 项任务可遍历”，还要覆盖 **3,157 会认 / 2,500 会写 / 2,162 词语**，并验证跨册同名任务、词语表与失败路径；② 31 条音频逐条播放，包内无明文音频，**IPC 不传解密字节**；③ iPad 竖/横/分屏三态无溢出；④ release 混淆包与后台暂停、过期回调不复用旧会话。

### M5（1.5–2 周）小组件 + 深链 + 出包
- 产出：每日一字小组件（iOS WidgetKit 独立 extension + App Group；Android AppWidget provider/receiver + 唯一 PendingIntent requestCode）、深链、`#q=` 分享、双端 release、商店材料。
- 验收：① 小组件各尺寸正常、断网可取当日字、日期/时区变更行为与主 App 一致；② 深链四态（冷启/暖启/重复 q/非法 q）与多字路由正确，AASA 与 `assetlinks.json` 可访问（D4 已定审核期也部署公开 Web，association 文件由该域名托管；若临时撤站，必须改用自定义 scheme 并同步关闭深链宣传）；③ 双端 release 真机全流程；④ 包体实测（**IPA/AAB 数字以实测替代 E3 估算**）+ Play 预检（含 16KB）。

---

## 6. 风险

1. **视觉复刻是唯一手艺活**（E3）。M2 拆成“先 3 字定方向、再 10 字验收”，把这条风险前置暴露。
2. **二进制格式的可验证性**：打包期必须做逐字段往返校验（M1 验收 ③④），否则一次坐标量化错误会静默污染全库；`斃`/`瀉` 的 1/9 尾数属已知例外，偏差上限必须落进报告。
3. **小组件是新的原生面**（E3）：两套原生 widget 代码 + 数据桥；Apple 对小组件不设额外门槛，但需避免“无有效内容”的观感，Android 需处理各厂商桌面差异。
4. **4.2 举证需要重新评估，不能沿用旧结论**：旧举证靠 Pencil 练习与 A4 打印，而本次两者都不做，**旧录屏与截图清单不可复用**。现有论据是小组件 + iPad 分栏 + 全量离线 + 原生加密音频——是否足够，要按新功能集单独过一遍并重录。
5. **按 D3 只保留功能、不涉及数据迁移**：历史、偏好、上次教材位置、生字本四项功能在 Flutter 内重实现（要求见 7.1）。旧 Capacitor 壳**从未上架**（E1：仓库 0 个 tag、无发布记录），不存在外部用户的历史数据，因此既不需要导出桥，也没有升级体验问题；**不要**为此写迁移代码。
6. **双轨漂移**：靠第 1 节三条原则压住；App 只做 Web 子集。
7. **旧 Capacitor 工程**：随阶段 B 迁入顶层 `capacitor/`（不再叫 `mobile-legacy/`），作为对照与回滚手段保留到 Flutter 过审并稳定运行；是否最终删除属后续决策。旧壳从未上架（无外部用户），因此**不存在“迁移窗口”约束**，回滚只需退回一次 git 提交。

---

## 7. 已定决策与其直接后果（2026-12-04）

| # | 决策 | 直接后果 / 必须做的事 |
|---|---|---|
| D1 | **教材结构保留**（不移除册次/单元/课文/语文园地） | 版权风险留存。缓解三条：① 商店文案与 App 内不出现任何教材品牌名与“官方/配套/指定”字样，只用“小学常用字表”；② App 内加一份「内容来源与权利说明」页（写清字表来源为公开通用字表与用户自行整理的教材用字清单，不做课文文本复制——**注意当前只存字表与词语，不存课文正文**，这是最有利的事实）；③ 备好应急发版流程：一旦收到投诉，能在 48 小时内出“去掉课文/单元结构”的版本。 |
| D2 | **申报儿童向** | Play 端进入 Families 政策：隐私政策 URL、目标受众问卷（13 岁以下）、内容分级、无广告、无数据收集、无外链诱导；Apple 端按 5.1.4 处理，若进 Kids 分类则**外链必须家长门控、不得含第三方分析**。小组件本身不受限，但点击后必须仍在 App 内、不跳出浏览器。 |
| D3 | **功能保留、无数据迁移**（2026-12-04 二次修正） | 旧 Capacitor 壳从未上架，无外部用户数据，故只重实现历史/偏好/上次教材位置/生字本四项**功能**，不写任何迁移路径。原“导出桥 + 1.0.1 发版”方案整体作废。7.1 已改写为功能对齐要求。 |
| D4 | **公开 Web 可部署** | 4.2 举证策略必须换：不能再靠“网页版不存在”。同时深链可复用网站域名（AASA / `assetlinks.json` 有地方托管，M5 反而简化）。代价是**审核员可以直接拿网页版做比对**，所以 App 必须让“只有在 App 里才成立”的能力成为主线，且 App 内不得出现“网页版/在浏览器打开”字样。 |
| D5 | **approved 产品文档对齐**（**已完成 2026-12-05**） | 本方案与 `docs/product/` 里已 approved 的 App 文档仍有冲突（例如 `capacitor-app.md` 仍以 Capacitor 壳为前提）。重写开工前必须新增或更新一份 approved 文档，写清“Flutter 为发布载体、Capacitor 壳为迁移期旧版本”，否则实现会被旧需求反向拉扯。→ 已落成 [`product/flutter-app.md`](product/flutter-app.md)（`status: approved`，2026-12-05），`capacitor-app.md` 转 `superseded`。 |

### 7.1 功能保留与数据边界（D3，2026-12-04 二次修正）

**保留的是功能，不是运行记录。** 以下四项在 Flutter 内重实现，语义必须与旧版一致：

| 功能 | 旧实现 | Flutter 侧要求 |
|---|---|---|
| 查询历史 | `src/web/history.js`，去重后新的在前，最多 10 条 | 同样的去重与排序规则、同样的 10 条上限；只存合格字符查询 |
| 偏好 | `src/web/preferences.js`，默认 `{speed:3, speechEnabled:true, group:true, locale:'auto'}` | 默认值逐键一致；含旧版把 `speed` 夹在 `[2,4]` 的既有行为（需显式确认是否保留，见验收③） |
| 上次教材位置 | `src/web/textbook-picker.js`，1 条（册/单元/课文） | 恢复上次位置；目标册/课文不存在时回落到该册首课，不报错 |
| 生字本 | `src/web/saved-queries.js`，≤30 清单 × ≤20 字 | 数据层实现但**默认不展示**（沿用既有“默认关闭生字本”决策） |

**为什么完全不涉及迁移**：旧 Capacitor 壳从未上架（E1：`git tag` 为 0、无 `docs/releases`、无商店发布记录），只有开发者本机的安装实例。没有外部用户，就没有需要保住的历史记录或偏好设置；本机那份数据可随时清掉重来。因此：

- 不实现读旧存储的代码、不留迁移标记、不做“首次启动导入”分支；
- 四项功能一律按**新装**设计，默认值即初始状态；
- 商店文案与发布说明不需要任何“保留原有设置”的承诺，因为不存在“原有”；
- M4/M5 排期里不再包含“旧壳发导出桥版本”这一项。

**验收（可机器判）**：① 四项功能在新装 App 内全部可用，行为与旧版一致（历史去重/排序/上限、偏好四键、教材位置回落、生字本数据层可读但界面不可见）；② 代码库内不存在任何读取旧 WebView 存储或迁移标记的路径（可用检索断言）；③ 偏好默认值与 `defaultPreferences` 逐键相等，`speed` 边界行为有明确结论并写进测试；④ 二次启动状态稳定，无重复写入。

---

## 8. 结构侧结论（已并入 Claude 结构评审，详见 `docs/仓库结构评估.md`）

1. **停跟踪三个生成目录：不做。** 评审给出硬证据——`prebuild` 的检查脚本直接读 `public/audio`、`public/textbooks`、`public/character-capabilities`，`git rm --cached` 会让干净克隆构建失败；且 v2 录音、教材 PDF 均无 Git 副本，不可当作可重建缓存；仓库也不会因此变轻（`.git/objects` 仍约 40 MB）。要真正源/产物分离，前置是先有“干净环境可生成或有不可变备份”的方案。
2. `refs/`：**阶段 A 内不搬目录**（阶段 B 迁至 `data/refs/`，见 [`阶段B迁移清单.md`](阶段B迁移清单.md) 第七节），给 `tools/proofread-textbooks.py` 与 `tools/prepare-textbook-pilot.py` 加 `--refs-dir` 指向外部备份，`sourceHashes` 的逻辑 ID 保持 `refs/...`，避免 corrections 哈希链连锁要求重生成 12 册。
3. 阶段 B（`web/` 收拢）时机：不再受“用户数据/发版顺序”约束——旧壳从未上架，回滚只需退回一次 git 提交，不需要商店层面配合。因此阶段 B 可以排在 M0 基线冻结之后、M1 写业务代码之前，趁 `data/` 布局尚未被 Dart 侧依赖时一次做完。搬家前**必须先迁 `.gitignore` 并复测密钥材料忽略规则**——评审实测目标路径下 `NativeAudioKey.swift`、`secure-audio/`、`native_audio_key_material.cpp` 全部 `git check-ignore` 无命中。可执行清单（拓扑、235 处路径、ignore 映射、验收矩阵）见 [`阶段B迁移清单.md`](阶段B迁移清单.md)。

## 9. 评审采纳记录（Claude Code，2026-12-04）

| 评审意见 | 处置 | 落点 |
|---|---|---|
| 5 周不现实，第 5 周必失控 | **采纳**，改 7–8 周（含 M0）+ 新增基线冻结 | 第 5 节 |
| 抽样 500 字不足以证明等价 | **采纳**，改全量 9,574 条逐字段往返等价。原先补充的"32 个非整数坐标字断言"已由全量比较取代（逐坐标无条件比较偏差，不再单列子集），保留的是全量偏差统计与 4 个被取整值的具名报告 | M1 验收 |
| 非字形文件是 4 个（含许可） | **采纳**，许可文件随包保留 | 2.1 / M1 |
| 教材体积数字错（12 个当前版本 1,680,168 B） | **采纳**，只打包当前 12 个 | 2.4 |
| `RandomAccessFile.read(offset,len)` 写法不成立、并发不安全 | **采纳**，改 `File.openRead(start,end)` 或独立句柄 | 2.4 |
| `src/main.js` 属 legacy 页，不该按行数迁移 | **采纳**，移出迁移表 | 第 4 节 |
| “行为单源”散文规范不够，要可执行 trace | **采纳**，三层结构 + 常量清单 | 第 4 节 |
| 原生音频不能直接复用（依赖 CAPPlugin / JNI） | **采纳**，改为“重写桥接、复用核心” | 第 3 节 |
| `.gitignore` 未覆盖 `app/`，必须先补再 create | **采纳**，列为前置条件 1 | 第 3 节 |
| 新旧同 ID 不能共存、namespace 易误改 | **采纳** | 第 3 节前置条件 4 |
| 基线不一致（dist 与 Android 同步包不同） | **采纳**，新增 M0 基线冻结 | M0 |
| A1「删 tmp 无风险」不成立 | **采纳**，改为按交接保留后再删 | 结构评估 A1 |
| A4 的 `public/README.md` 会被打进产物 | **采纳**，改放 `docs/` | 结构评估 A4 |
| A5 refs 硬编码 + 无 Git 副本 | **采纳**，改为 `--refs-dir` 外部指向、逻辑 ID 不变（不再改键名） | 结构评估 A5 |
| **A3 停跟踪产物会让干净克隆构建失败** | **采纳，撤销 A3**；源/产物分离推到阶段 B，前置是可恢复方案 | 第 8 节 |
| 4.2 举证依赖旧练习/打印，需重评 | **采纳**，旧录屏不可复用 | 风险 4 / 决策 3 |
| 包体 25–30 MB、首启 200 ms 是 E3 | **已闭合**：首启已由 iPad release（144/221 ms）与 MI8 debug（1662 ms）实测替代；包体仍待 release IPA 实测 | 2.4 / M5 |
| ARB 生成不是简单提取（动态消息 + 有序替换） | **采纳**，生成器要处理 placeholder 与快照测试 | M3 |
| Unicode 用 rune 而非 UTF-16 | **采纳** | 2.4 |
| 未跟踪方案与 approved 产品文档冲突 | **采纳**，落成 D5 | 第 7 节 |
| 「重写必要性未被性能证据证明」 | **部分保留**：pack 相对 JSON pack 只省 1.9 MB，但省掉运行时 path 解析与近万 asset 才是主收益。若你要求，我先做一支 10 分钟基线测量（启动/翻字/构建耗时）再动手 | 待你决定 |
| 10 字截图不能证明全库等价 | **采纳** | M2 验收 |

## 10. 下一步（待你确认后执行）

0. 可选：先做性能基线（启动/翻字/AssetManifest 构建耗时）——用于回答“重写必要性”。
1. 建任务卡 `T-00xx-flutter-m0`（基线冻结 + ignore + 结构 A）。
2. `web/tools/app-pack/build-pack.mjs` + `app/tool/verify_pack.dart`，出 M1 实测报告。
3. 进入 M2 前先出 3 字渲染原型给你定方向。
