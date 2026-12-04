# 淇淇笔顺（Bishun）双端上架评估：亮点与优化

- 评估对象：`~/Developer/Garage/Bishun`（Vite 原生 JS + Capacitor 壳，iOS / Android）
- 评估时间：2026-12-03
- 性质：评审文档，未改任何代码，未提交
- 证据等级沿用项目约定：**E1 已实测 / E2 文档或源码 / E3 推断 / E4 未验证**

---

## 一、上架态势（事实先摆清）

| 项 | 现状 | 证据 |
|---|---|---|
| 形态 | Capacitor 本地壳 + 打包进 App 的 `dist-app`（非远程加载） | E1 `capacitor.config.json` `webDir: dist-app` |
| 标识 | `com.forceorigin.bishun`（iOS/Android 一致，已注册过训练） | E1 |
| 版本 | iOS `1.0` / build `1`；Android `versionName 1.0` / `versionCode 1` | E1 |
| 系统要求 | iOS 15.0；Android minSdk 24 / target **36** / compile **36** | E1（满足 Play 2026-08-31 起 API 36 强制） |
| 权限 | Android 仅 `INTERNET`；iOS **零**隐私权限声明 | E1 |
| 包体 | `dist-app` 54 MB，其中 `characters` 47 MB、`textbooks` 2.7 MB、`assets` 0.6 MB | E1 |
| 网络 | 构建产物里 grep 不到任何 `http(s)://` 外链 | E1 |
| 商店资产 | 无 App Store / Play 元数据、截图、隐私政策；无 `PrivacyInfo.xcprivacy` | E1 |
| 流程 | 无 CI；出包靠 `npm run app:build` → `cap sync` → Xcode/Android Studio 手工 | E1 |

一句话判断：**代码侧的“能跑”已经成立（离线壳、原生加密音频、XCUITest 都有），真正缺的是“能审”——商店元数据、隐私合规、儿童向定性、教材内容版权，这四件目前都是空白。**

---

## 二、功能亮点（可直接当卖点）

1. **完全离线，一个 App 带走 9,574 字库**（E1/E2）
   全部字形、教材、音频都打进包内，断网可用。这在同类“查笔顺”应用里是硬差异——大多数要么在线查、要么只有几百字。

2. **笔顺动画 + 笔画名称语音，是“看得懂”而不是“看得见”**（E2）
   HanziWriter 真实轨迹 + 31 条用户自录笔画音（原生加密存放、原生解密播放，明文不出 WebView）。低龄孩子最需要的就是“这一笔叫什么”，这条是本品类少见的完整度。

3. **小学教材 1–6 年级 12 册字表已接入**（E2）
   350 项有字任务、3,157 条会认 / 2,500 条会写、词语表 2,162 条。家长付费意愿最集中的场景就是“跟着课本练”，这是留存和口碑的核心。

4. **屏幕练习（描红 / 背临）已在 iPad + Apple Pencil 真机确认**（E2）
   下一笔提示、重写、写完统计，且不评分、不做虚假“掌握度”。克制本身就是信任感，也是审核喜欢的样子。

5. **打印练习纸**：A4 纵向、米字格/田字格、三档格子、每字 1–3 行、范字 + 描红 + 空白（E2）
   这条是“线上工具做不到、只有 App/网站能给”的功能，家长会为纸质练习纸买单。

6. **零账号、零广告、零内购、零追踪、零后端**（E1 权限与依赖可证）
   对上架的直接价值：不触发 IAP、ATT、数据共享、账号删除等一整片审核分支；对家长的说服价值更高。

7. **真·简体 + 繁体界面**（E1 `src/web/i18n.js`，zh-Hans / zh-Hant 跟随系统并可手动切换）
   港澳台分发时这是“本地化”，不是“翻译”。

8. **工程纪律可交付**：Node 回归 + XCUITest、资源/读音/笔画覆盖门禁会阻断构建、R8 与 NDK 编译已加固、临时产物归 `tmp/`（E2）
   审核最怕“上传就崩”，这套门禁让它不太可能发生。

---

## 三、P0｜上架阻断级风险（发布前必须处理）

### 1. Apple 4.2 Minimum Functionality：WebView 形态是本案最大审核风险

**条文原文（E2，Apple 官方指南）**：
> 4.2 Minimum Functionality — Your app should include features, content, and UI that elevate it beyond a repackaged website. If your app is not particularly useful, unique, or “app-like,” it doesn’t belong on the App Store.
> 4.2.2 — Other than catalogs, apps shouldn’t primarily be marketing materials, advertisements, web clippings, content aggregators, or a collection of links.

**拒审判词的典型措辞（E2，Apple Developer Forums 案例原文）**：
> Your app provides a limited user experience as it is not sufficiently different from a mobile browsing experience. As such, the experience it provides is similar to the general experience of using Safari. **Including iOS features such as push notifications, Core Location, and sharing do not provide a robust enough experience** to be appropriate for the App Store.
> …you may wish to build an HTML5 web app instead.

**判定口径（E2/E3，多源一致）**：审核员不看“是否用了 WebView”，而看“这台手机上它做了 Safari 做不到的什么”。判据是**核心功能是否依赖 native 能力**，而不是“有没有发通知/分享”这类装饰性加料。第三方复盘（Lovable/Capacitor 套壳被拒）给出的修复方向同样是：原生导航、清除 web 残留（页脚/外链/cookie 条）、把“只在 App 里成立”的能力做成主路径。

**本项目的风险等级（校准）**：**高概率被拒一次、可修复**，不是“必然被拒”。
- 削弱风险的事实：内容全部打包进包（非远程 URL）、断网可用、有原生加密音频、有 Pencil 练习、有打印（E2）。
- 放大风险的事实：UI 源自网页、单一 WKWebView 承载全部界面、无原生导航（E1，`capacitor.config.json` + 页面结构）。
- 结论：4.2 是本项目**唯一可能导致“一次提交即失败”的条款**，其余条款都是可补齐的资料问题。

**举证动作（必须主动做，不要等审核员发现）**：
- Review Notes 用英文写清“为什么必须是一个 App”：offline / no network requests / native encrypted audio pipeline / iPad + Pencil practice / A4 print；逐条对应上面 4.2 的判据；
- 附真机录屏（启动 → 查“永” → 播放 → 练习 → 打印预览）；
- **审核期间不要公开部署网页版**（README 记载 `/` 候选版尚未部署，这是利好，务必保持到过审）；
- 界面里不能出现浏览器地址栏、外链跳转、`target=_blank`、页脚/“在浏览器打开”。

**⚠️ 决策记录缺口（E1）**：`docs/adr/ADR-0001~0004`、`docs/product/capacitor-app.md`、`docs/App封装方案.md`、`docs/Web重构计划.md` 全文检索 **无 “4.2” / “Minimum Functionality” / “审核风险” 任何字样**。也就是说，引入 Capacitor 时只做了技术选型，没有把“审核形态风险”作为选型的约束条件记录。
→ 建议补一条 ADR（如 ADR-0005「Capacitor 形态的审核风险与举证责任」），把上述判据、举证清单、“审核期不部署网页版”写成长期约束，避免后续把“加个分享/通知”当成解法。

### 2. 儿童受众定性没有做，这是合规分叉点
产品定位“面向小朋友”（E2 README 首句），但两个商店都有一整套儿童规则：
- **Google Play Families**：目标受众问卷一旦勾选 13 岁以下，Families 政策强制生效（无广告 ✅、无个人数据收集 ✅、**必须有隐私政策 URL** ❌、内容分级、不得诱导外链）。
- **Apple**：Kids 分类有额外限制（外链需家长门控、禁止第三方分析）；即使不进 Kids 分类，面向儿童也应按 5.1.4 处理。
→ 决策点只有一个：**首版是否申报“专为儿童”**。建议申报（你的产品天然合规、能吃到儿童类目流量），代价是把隐私政策、家长门控、外链零化做干净。

### 3. 教材内容的版权基础是空白（我最担心的一条）
12 册的“册次—单元—课文—语文园地”结构 + 会写/会认字表 + 词语表，来源是“原资料”（E2 README）。但 `docs/小学教材十二册接入.md`、`docs/小学教材一年级上下册.md` 里 **grep 不到任何“版权/授权/著作权/人教版/部编”字样**（E1）。
→ App Store 5.2.1（知识产权）和 Play 的 IP 政策都可能被投诉触发，且这是“权利人一投诉就下架”的类型。
→ 处置建议（按成本从低到高）：
1. **App 版去掉课文标题、单元结构与“语文园地”目录**，只保留“第 N 册 · 会写字/会认字/词语”这类字表聚合——单个汉字与词语本身不构成作品，目录结构才是；
2. 商店文案不出现任何教材品牌名，只写“小学常用字表”；
3. 若确实需要保留课本结构，先取得授权或改用人教社公开的电子教材许可，否则别把这一项当卖点宣传。

### 4. 不能把“全库 9,574 字”说成“权威审定”
教材范围 2,983 字做过笔画名称核验，全库其余部分**未做教学审定**（E2 README 多处明确“不代表教学审核”）。
→ 文案禁止出现“权威/教育部/审定/标准笔顺”这类表述；正确说法是“覆盖 9,574 字，教材用字逐笔校验”。这条是 2.3.3 与虚假宣传的双重红线。

### 5. 元数据与截图必须来自“默认构建”
默认构建 **不含拼音点播、不含生字本**（E2 `docs/product/capacitor-app.md` + T-0022/T-0023）。
→ 截图和文案里一旦出现可点击的拼音喇叭或“我的生字本”，就是“描述与实物不符”（OneComic 已经因 2.3.3 吃过一次亏）。截图请全部用默认包、默认开关拍。

### 6. 名称与 ASO 基本没做
`淇淇笔顺` 不含任何搜索词（E1，iOS `CFBundleDisplayName`、Android `strings.xml`）。同时 `CFBundleDevelopmentRegion = en` 而界面只有中文（E1）——元数据语言与实际不符。
→ 建议：App Store 名称 30 字符用足，如「淇淇笔顺 - 汉字笔顺动画与小学字表」；Play 标题 30 字符 + 短描述 80 字符；关键词塞 `笔顺/笔画/小学/生字/拼音/练字`。若用孩子的小名做品牌，注意开发者名称会随商店公开。

### 7. 隐私政策与隐私清单都缺
iOS 没有 App 级 `PrivacyInfo.xcprivacy`（E1，`find` 无命中），两店都要求隐私政策 URL（即使“不收集任何数据”也要有，且要写明“无第三方 SDK、无网络请求”）。
→ 隐私清单要声明 required-reason API（UserDefaults、文件时间戳、磁盘空间）与“不追踪”。

### 8. 首发地区建议收敛
界面中文、审核员多为英文语境。建议首版**只上架中国大陆 + 香港/澳门/台湾**（Apple 与 Play 都支持地区限制），把英文 review notes 与录屏备齐；等英文界面或英文说明成熟再扩区。这样能把 2.1（信息不足）和 2.3.3（元数据不准）的触发概率压到最低。

---

## 四、P1｜体验与转化（决定评分和留存）

1. **包体 54 MB，其中 47 MB 是字形数据**（E1）。作为一个“查字工具”偏大，首装转化和低端机存储都会受影响。
   → 建议把 `characters` 打成压缩归档（gzip/zstd），复用已有的“原生资源 + 原生解密”通道按需解压读取，预计能砍到 15–20 MB 量级。这条不动业务逻辑，只动打包层。

2. **打印在 App 里到底能不能用，目前没有证据**（E4）。`打印练习纸` 是核心卖点，但 WKWebView 的 `window.print()` 在 iOS 上通常不可靠。
   → 必须先在真机验证：不可用就要么加原生打印桥（`UIPrintInteractionController` / Android PrintManager），要么在 App 内把打印降级为“导出 PDF 分享”。**别让卖点在 App 里是坏的**。

3. **首启是空输入框**（E2）。审核员和家长的第一次打开没有任何抓手。
   → 首启预填一个字（“永”或孩子名字里的字）＋ 一个“一年级字表”快捷入口，成本很低，对审核的第一印象帮助很大。

4. **iPad 大屏没被利用**（E3，界面是居中单画布）。iPad 是这个产品最好的载体，建议教材列表与画布做分栏，练习时左侧字表右侧大字格。

5. **无障碍没验证**（E4）。笔画名称播报已经解决“听”，但 VoiceOver 语义、动态字体、焦点顺序未测；儿童类目和无障碍标签都吃这块。

6. **繁体不是只有界面**：既然有 zh-Hant UI，商店文案与截图也应出 zh-Hant 一套，否则港澳台用户看到的是简体元数据。

---

## 五、P2｜工程与发布效率

1. **版本号三处写死**：`package.json 1.0.0`、`android/app/build.gradle 1.0/code 1`、`ios project.pbxproj 1.0/build 1`（E1）。建议一个 `tools/version.mjs` 单源写入，避免“包内版本和商店版本不一致”。
2. **无 CI**（E1）：出包链路是 `app:build → cap sync → 手工归档`，建议最小流水线把“资源门禁 + 密文集合校验 + 出包”固化成一条命令，失败即停。
3. **Android 16KB 页对齐要过 Play 预检**（E4）：Capacitor 自身无预编译 `.so`，通常没问题，但 targetSdk 36 的新应用会被硬拦，必须看预检报告逐条清零，别凭推断放行。
4. **`INTERNET` 权限建议删掉**（E1 清单里仍在）。完全离线 + Capacitor 本地 scheme 不需要网络权限；删掉之后“无网络请求”的隐私叙事才站得住，Data safety 也更好写。
5. **R8 保留规则要覆盖 WebView 的 JS 桥**（E2 已有加固记录）：混淆后 Capacitor 插件反射调用失效是最常见的“上架就崩”来源，出包前用 release 包真机跑一遍全流程。
6. **零崩溃可见性**：建议做本地崩溃日志 + 用户主动导出（不联网），守住“无追踪”口径同时保留排障能力。

---

## 六、上架前检查清单

### Apple App Store
- [ ] Apple Developer 账号与 `com.forceorigin.bishun` App 记录已建（类型：免费 / 教育或工具）
- [ ] App 级 `PrivacyInfo.xcprivacy`（required-reason API + 不追踪）
- [ ] 隐私政策 URL（中英双语）
- [ ] Review Notes 英文：离线、无账号、原生音频、练习与打印路径 + 真机录屏
- [ ] 截图（默认构建）：iPhone 6.7"/6.5" + iPad 12.9"，简体 & 繁体两套
- [ ] 名称/副标题/关键词/描述按“教材用字逐笔校验，全库未审定”口径写，不含教材品牌
- [ ] 年龄分级（4+）与“专为儿童”相关声明、外链家长门控核查
- [ ] 打印功能真机可用（或已降级为导出 PDF）
- [ ] 审核期间公开网页版保持不部署

### Google Play
- [ ] 应用创建、`com.forceorigin.bishun` 首次上传（包名此后不可改，确认无误）
- [ ] 目标受众与内容分级问卷（含 13 岁以下即触发 Families 政策）
- [ ] Data safety：无收集、无共享；隐私政策 URL
- [ ] 商店素材：512 图标、1024×500 横幅、≥2 张手机截图 + 平板截图
- [ ] 标题 30 / 短描述 80 / 完整描述，按同一口径写
- [ ] target API 36 ✅、16KB 页预检、release 签名、`debuggable=false`
- [ ] 内部测试 → 封闭测试 → 生产（视账号类型是否需满足测试门槛）
- [ ] 提交后打 tag（`googleplay/v1.0-b1`），沿用你既有的“提交必打 tag”规则

---

## 七、建议执行顺序

1. **本周（全是文档与决策，不写代码）**：定“是否申报儿童向”→ 写隐私政策 → 版权处置决策（是否剥掉课文结构）→ 写商店文案与英文 review notes。这四件决定能不能过审。
2. **接着（1–2 天代码）**：真机验证打印并决定原生打印桥或导出 PDF；首启预填字 + 一年级字表入口；删 `INTERNET` 权限；补隐私清单。
3. **出包**：压缩 `characters` → `cap sync` → 归档 → TestFlight / Play 内部测试 → 真机全流程回归（含 release 混淆包）。
4. **提审**：iOS 与 Play 首版同时提交，地区限中国大陆 + 港澳台；截图全部来自默认构建。
5. **过审后**：再考虑把“拼音点播 / 生字本”作为 1.1 的开关版本，并同步更新截图与描述（不要提前宣传）。

> 一句话取舍：**Bishun 的技术底子已经够上架，卡住它的不是功能，是“能不能被审”——先把 4.2（别像网页壳）、儿童向合规、教材版权、隐私政策这四张纸办完，再谈打包和截图。**
