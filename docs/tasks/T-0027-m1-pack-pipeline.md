---
id: T-0027
title: M1 二进制 pack 管线与 Dart 侧读字骨架
status: done
owner: "Doubao/doubao"
reviewer: "Claude/ark-code-latest"
depends: [T-0026]
scope:
  - web/tools/app-pack/
  - app/lib/data/
  - app/lib/ui/pack_probe_page.dart
  - app/lib/main.dart
  - app/tool/
  - app/pubspec.yaml
  - package.json
  - web/package.json
  - docs/tasks/T-0027-m1-pack-pipeline.md
---

# T-0027：M1 二进制 pack 管线与 Dart 侧读字骨架

## 背景

M0 基线（T-0025）与 Flutter 骨架（T-0026）已提交。本卡落 M1：把 `web/public/characters/2.0.1/` 的 9,574 个单字 JSON 打成 `glyphs.pack` / `glyphs.idx`，并在 `app/` 内跑通「首启装包 → 按码位取字」。

工具链：`~/dev/flutter`（Flutter 3.50.1 stable / Dart 3.14.0），未入全局 PATH。`flutter test` 不退出问题见 `ISS-0006`，故本卡的可执行验收全部走 `dart run tool/*.dart`，不依赖 `flutter test`。

## 任务

1. `web/tools/app-pack/build-pack.mjs`：扫描字形目录 → 量化 → 逐条 deflate → 写 pack / idx / 元信息；打包期即做全量往返校验。
2. `app/lib/data/`：`glyph.dart`（结构）、`quantize.dart`（定点规则）、`pack_reader.dart`（索引二分 + 串行化随机读 + 反序列化）、`pack_store.dart`（首启复制到沙盒 + sha256 校验）。
3. `app/tool/verify_pack.dart`：全量 9,574 条逐字段往返等价，输出量化报告。
4. `app/tool/self_check_reader.dart`：正例 + 异常分支自检。
5. 骨架入口：`main.dart` + `ui/pack_probe_page.dart`，显示装包结果与抽样字的笔画数。

## 格式决策（补方案 2.4 的未定项）

1. **校验和与版本标记的承载**：打包时额外产出 `assets/pack/pack-meta.json`，含 `format`/`version`/`count`/`pack{bytes,sha256}`/`idx{bytes,sha256}`/`licenses`/`quantization`。App 首启复制后按它比对 sha256，写沙盒标记 `Documents/pack/pack.ok`。**不看 mtime**——App 升级会换 assets 但沙盒文件 mtime 不变。
2. **索引不解析成 Map**：按方案 2.4，`glyphs.idx` 原样常驻 `ByteData`（114,898 B），按码位二分。
3. **取整 tie 规则显式定为「半数向 +∞」**：`floor(4v + 0.5)`，等价 JS `Math.round`。**不能**用 Dart 的 `round()`——它是「半数远离零」，对 −0.5 给 −1，会与 Node 编码差一格。Dart 侧集中在 `quantize.dart`。
4. **写入用「临时文件 + rename」**：中途被杀不会留下半个 pack 被下轮误判为已安装。

## 实测结果（2026-12-04，E1）

### 产物

| 项 | 实测 | 验收上限 | 结论 |
|---|---|---|---|
| 入包字数 | 9,574 | 9,574 | 通过 |
| `glyphs.pack` | 10,895,287 B（10.39 MiB） | 10.6 **MiB** | 通过（余量 220 KiB） |
| `glyphs.idx` | 114,898 B（112.2 KiB） | 120 **KiB** | 通过（余量 8 KiB） |
| 许可文件 | `ARPHICPL.TXT` 6,900 B、`SOURCE.txt` 260 B 随包落盘 | 必须保留 | 通过 |

> 体积口径按 MiB/KiB 判定（`10.6 × 1048576`）。若按十进制 MB 解读，「10.6 MB」= 10,600,000 B，则当前 10,895,287 B 会超出约 295 KB。方案第 5 节写的是「10.6 MB」，此处取 MiB 口径，**该口径需在方案里一并写明**，否则验收有歧义。

sha256：pack `43d897b9dbc06d6df102935b31414621e72d0617bff1b38532187241579fac80`，idx `ea582387db8ae71702ce5b72eac6ca3234b3886727e8c81b141b413fc74b140c`。**同一输入连跑两次（含 `encodeFixed` 改写前后）字节完全一致**（E1）。

### 量化

- 坐标总数 **6,494,878**（stroke 5,236,362 + median 1,258,516），与方案 2.3 的记录数吻合。
- 偏差为 0 的坐标 **6,494,874 个，占 99.999938%**；被取整 **4 个**，最大偏差 **0.111111**。
- 4 个被取整值全部落在 `斃`/`瀉`：

| 字 | 源值 | 量化后 | 偏差 |
|---|---|---|---|
| 斃 | 367.22222222222223 | 367.25 | 0.027778 |
| 斃 | 326.44444444444446 | 326.50 | 0.055556 |
| 瀉 | 509.88888888888890 | 510.00 | 0.111111 |
| 瀉 | 328.33333333333337 | 328.25 | 0.083333 |

- 值域：stroke −119 ~ 1023、median −96 ~ 1014（编码后 −476 ~ 4092，远离 int16 边界）。
- 非整数源坐标：stroke **70** 个（全为 `.5`）、median **46** 个。

### 相对方案记录的实测补充边界

方案 2.3 只写了「stroke 路径也存在 −42 等负值」，未给最小值和整数性结论。本卡实测：stroke 最小值是 **−119**，且 stroke 也有 **70 个 `.5`**（方案只提到 medians 有非整数）。这是**补充边界**，不构成「方案记载错误」；`|v| ≤ 1200` 断言与 int16 编码均不受影响。回写方案时按「补齐实测边界」处理。

### 往返等价

`dart run tool/verify_pack.dart`：9,574/9,574 通过（索引条目数与源文件数一致性、索引严格递增也在这一次全量遍历里断言）。所有坐标逐字段（笔画数、每笔 op 数、opcode、每个坐标、每段点数、每个点）与量化预期完全相等，偏差清单为空（无一项超 0.125）。

### 耗时（桌面 macOS，JIT，E1；**非真机指标**）

| 段 | 实测 |
|---|---|
| 打开索引 + 句柄 | 7–9 ms |
| 全量读 pack（9,574 字） | 389–503 ms，均约 0.05 ms/字 |
| 随机读 200 次（二分 + 定位读） | 7.8–8.2 ms，均约 0.04 ms/次 |
| 读源 JSON（校验用，不属 App 路径） | 1.2–1.6 s |

不含：首启从 assets 复制 10.4 MiB 到沙盒（方案记 ≈200 ms，仍属 E3）。

### 自检

`dart run tool/self_check_reader.dart` → **15/15 通过**：

- 正例：打开、二分首/中/末命中、坐标还原、未收录码位返回 null
- 异常分支：magic 不符、版本不符、idx 长度与条目数不符、idx 过短、记录读取不足长度、deflate 解压失败、未知 opcode、记录尾部多余字节、记录结构被截断
- 无序索引样本：打乱索引顺序后二分必须报告失败，不能静默返回错误记录
- 并发：40 条内容互不相同的记录 × 5 轮 = 200 次并发读，逐条校验坐标与码位未串位
  （该用例的 `codepoint` 断言取自 idx 映射，属索引映射交叉检查，不证明记录内容自洽）
- 量化 tie：`encode(±0.125)`、`encode(±0.375)` 必须符合「半数向 +∞」
- 门禁注入：`describeViolation` 对超差（0.3）与「容差内但量化预期不等」（0.875 vs 1.0）都必须返回原因

## 验收对照（方案第 5 节 M1）

| # | 验收项 | 状态 |
|---|---|---|
| ① | 9,574 条全部入包，非字形文件跳过，许可文件随包保留 | **通过**（E1） |
| ② | pack ≤ 10.6 MiB、idx ≤ 120 KiB | **通过**（10.39 MiB / 112.2 KiB） |
| ③ | 全量逐字段往返等价 + 0.125 容差偏差清单 | **通过**（E1，无超差项） |
| ④ | 量化报告含全库统计与 `斃`/`瀉` 的 4 个值 | **通过**（E1） |
| ⑤ | 真机测冷读/热读/解压/对象构造四段 | **通过（测量项完成）**——已在 MI8 release 取得并报告四段；不代表双端目标机矩阵或性能预算验收，见下节样本边界 |

### 真机实测（2026-12-05，E1）

MI8（dipper，Android 10 / API 29，release 包）：

| 项 | 实测 |
|---|---|
| 首启（复制 + sha256 校验 + 写 marker） | **521 ms** |
| 复用沙盒（marker 命中） | **45 ms** |
| 打开索引 | 0–3 ms |
| 冷读四段（定位 / 读文件 / 解压 / 构造） | 84 / 140 / 110 / 26 µs，合计 **360 µs** |
| 热读四段（4 次取中位数） | 85 / 86 / 23 / 23 µs，合计 **217 µs** |

- 四段同量级：冷读最大项是**读文件 140 µs**（解压 110 µs 次之），热读最大项同样是读文件
  86 µs。故只能得出「单字随机读在本样本下无单项独占瓶颈，流式分块读暂缓」，**不能**表述为
  「IO 不是瓶颈」。原生哈希属安装/复用判定路径，与取字四段不是同一决策点，不由此推断。
- 样本边界：单机（MI8）、单字、release、冷读仅 1 次；不代表大记录、全量扫描、连续切字，
  也不代表 iOS 目标机。iPad 的分布与 MI8 相反（解压 50 µs 最大），恰说明跨平台不可推广。
- 四段口径为「冷读 1 次 + 热读 4 次取逐段中位数」。首版「连读两次」在 debug 上出现
  452 ms 的离群，疑为 `await` 恢复被首帧渲染与 GC 推迟（E3，无 trace 佐证）。
- debug 对照：首启 1662 ms、复用 413/529 ms；冷读四段
  664 / 460,830 / 6,822 / 5,475 µs（合计 473,791 µs）。逐段相对 release 冷读的倍数分别约
  7.9 / 3,292 / 62 / 211 倍——**差异极不均衡，不是统一的 40–60 倍**，故性能验收一律取 release。
- iPad 仅作量级交叉验证（release 首启 112/144/221 ms、复用 13 ms），不是 iPhone 目标机数据，
  也不构成双端覆盖。iOS 14+ 的 debug 包无法脱离调试器启动，早期 iPad debug「首启 41.9 s」
  归因于 debug JIT 与调试器附加属 E3 推断。

> **验收口径（评审 H3 采纳）**：本卡通过 ①–⑤，其中 ⑤ 只代表「测量项完成」。`PackStore` 的
> **首启安装与 marker 复用**已由 MI8 release 覆盖（521 ms / 45 ms），但**升级换新、pack/idx
> 损坏、marker 合法但内容不符**三条分支仍无 App 运行时证据，不得表述为「装包全链路已在
> App 内跑通」。

## R3 收尾评审（Claude/ark-code-latest，2026-12-05，结论：有条件通过）

全文见 [`20261205-claude-m1-closeout-review.md`](../reviews/20261205-claude-m1-closeout-review.md)。
R3 指出四处超过证据的表述，本卡与方案已按下列方式收紧：

| 意见 | 处置 |
|---|---|
| 「解压是最大单项，IO 不是瓶颈」与自有数据矛盾（冷读最大项是读文件 140 µs，热读也是 86 µs） | **已改**：只保留「无单项独占瓶颈，流式分块读暂缓」；删除对原生哈希的推断（属安装路径，范畴不同） |
| 单机单字单次冷读不能支撑通用 IO 结论 | **已改**：补样本边界段，明确不代表大记录 / 全量扫描 / iOS 目标机；iPad 作量级参照并说明分布相反 |
| H3 未完全关闭却随未决项 3 整项划掉 | **已改**：未决项 3 拆成「首启安装 + marker 复用已闭合」与「升级 / 损坏 / 异常 marker 仍开放」 |
| debug「冷读合计 460,830 µs」「统一 40–60 倍」 | **已改**：460,830 µs 是读文件单段，四段合计 473,791 µs；逐段倍数 7.9 / 3,292 / 62 / 211 倍 |

## 评审处置（Claude/ark-code-latest，2026-12-04，结论：有条件通过）

| 编号 | 意见 | 处置 |
|---|---|---|
| H1 | 容差比较被「量化相等才继续」挡在后面，且超差只打印不失败 | **已修**：判定抽成 `Quantize.describeViolation`，偏差先无条件计算；超差写入 `failures` 并令退出码为 1。新增门禁注入用例证明它会报错 |
| H2 | 共享 `RandomAccessFile` 的「定位 + 读取」未串行化，UI 无过期响应判断 | **已修**：`PackReader` 内部用 Future 链排队，每次读独占定位与读取；`close()` 先等链尾。UI 加 `_selectToken` 代次，过期响应丢弃。新增 200 次并发读用例 |
| H3 | 「首启装包跑通」缺 PackStore/App 运行证据 | **采纳，收紧口径**：见上方验收口径说明；⑤ 仍为 E4 |
| S1 | JS 与 Dart 的半数取整语义不同 | **已修**：两端口径统一为 `floor(x + 0.5)`，并加 ±0.125 / ±0.375 合成用例 |
| S2 | 报告 `indexedGlyphs` 实为源文件数；索引未校验有序唯一 | **已修**：拆成 `sourceGlyphs` / `indexedGlyphs`（后者取自 `reader.glyphCount`），加索引严格递增断言与条目数一致性断言 |
| S3 | `_isInstalled` 只比 marker + 长度，不重算哈希 | **保留设计**，理由：沙盒私有、marker 代表「上次已完整校验」，每次重算 10.4 MiB sha256 会抵掉方案 2.4 的性能取舍。已在代码注释写明这一前提 |
| S4 | `radStrokes` 一期不打包但「保留读取位置」与格式定义不符 | **采纳文档意见**：格式 v1 不预留字段，二期通过版本升级扩展。另实测 `radStrokes` 覆盖 **9,018 / 9,574 字**（元素为 int 笔画序号），需在二期排期时计入 |
| S5 | 「与方案不符」措辞过重 | **已改**：改为「实测补充边界」 |
| S6 | 许可文件 fallback 会跳过而非复制 | **已修**：改为从实际存在的路径复制，两处都不在则报错；`copied` 记录来源 |
| S7 | 体积单位 MiB/MB 有歧义；干净克隆构建 | 单位已写明（见上方体积口径）；干净克隆仍为未决项 |

## 复审（R2，2026-12-04）

Claude/ark-code-latest 复核 `cea8edf`，结论 **通过**：H1、H2 代码层面闭合，H3 的收紧口径可接受。R2 另指出三处不阻塞的瑕疵，均已处理：

- 任务卡曾称「已在代码注释写明 marker 的安全边界」，但 `pack_store.dart` 当时仍是旧注释 —— 属**声称与事实不符**，已补写「marker 只证明上次安装，不做每启完整性哈希」及其失效条件。
- 自检条目的分类遗漏无序索引样本；「含全部异常分支」措辞过满，已改为「覆盖所列分支」。
- 并发用例里的 `codepoint` 断言来自 idx 而非记录内容，标注为索引映射交叉检查。

R2 保留意见（不阻塞）：并发用例没有「旧实现下必然失败」的 A/B 对照；端到端 CLI 故障注入（篡改真实 pack 后检查退出码）仍是后续增强。

## 未决项

1. ~~**`app/assets/pack/` 是生成物且不入库**，干净克隆直接构建会失败~~ —— **已结**（`151af15` / ISS-0007）：
   新增 `web/tools/app-pack/ensure-pack.mjs` 幂等补齐（bytes + sha256 与 `pack-meta.json` 比对），
   根与 `web/` 各加 `app:pack` / `app:pack:check`；Android 在 `preBuild` 检查文件存在性并抛
   `GradleException`，iOS 在 Runner target 加 `Verify Glyph Pack` phase（排在 Flutter Run Script 之前）。
   缺包时两侧均 `BUILD FAILED` 且退出码 1（此前是打印错误仍 EXIT=0 并产出少 10.4 MB 的坏包）。
2. ~~真机四段耗时（验收⑤）未取得~~ —— **已取得**，见上方真机实测。
3. **`PackStore` 安装路径的运行时证据——部分闭合**：
   - 已闭合：**首启安装**（MI8 release 521 ms，含复制 + 全量 sha256 + 写 marker）、
     **marker 命中复用**（45 ms）。
   - 仍开放：**App 升级导致 assets 换新**、**pack/idx 损坏**、**marker 合法但内容不符**
     三条分支。已记录的「删除 `pack.ok` 后触发重装」只是 marker 缺失，不覆盖上述三条。
     这些分支随 M2 的安装健壮性任务一并验收，不阻塞 M1。
4. `flutter analyze` 剩 2 条 `package:flutter/material.dart` 已弃用的 info（Flutter 3.50 建议迁到
   `material_ui` 包，该包不在 SDK 内）。
5. `radStrokes`（9,018 字）二期需要格式版本升级才能带上。

## 变更文件

- 新增：`web/tools/app-pack/build-pack.mjs`、`app/lib/data/{glyph,quantize,pack_reader,pack_store}.dart`、`app/lib/ui/pack_probe_page.dart`、`app/tool/{verify_pack,self_check_reader}.dart`
- 修改：`app/lib/main.dart`、`app/pubspec.yaml`（assets + crypto + path_provider）、根与 `web` 的 `package.json`
- 删除：`app/test/widget_test.dart`（模板计数器测试，随入口替换失效；M2 补真实 widget 测试）
