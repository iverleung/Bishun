结论：**通过**（R2 修复复审；不等于完整 M1 的真机验收⑤已完成）

# T-0027 M1 二进制 pack 管线与 Dart 读字骨架独立评审

- 评审者：Claude/ark-code-latest（独立会话，非 Owner `Doubao/doubao`）
- 日期：2026-12-04
- 评审提交：`e0e6e59ee7cb519d98707d806faf8a1f20f58b61`
- 依据：`docs/Flutter重写方案.md` 2.3/2.4/5/6、T-0027 任务卡与交接、`AGENTS.md`、提交实现及 `tmp/pack-build.json`、`tmp/pack-quantize.json`、`tmp/verify-pack.json`。
- 证据边界：本轮未复跑 Node/Dart 打包和自检；尝试运行仓库内只读扫描脚本被当前执行策略拒绝。因此运行结果只作为作者提供的 E1 材料审查，不冒充本轮实测。本轮实际执行 `git diff --check e0e6e59^ e0e6e59`，无输出、通过；`tmp/m1-npm-test.log:1646-1650` 记录 npm 测试 263/263、fail 0，但该测试不覆盖本卡新增 Dart 读取端。

## 一、硬问题（必须修正或补证）

### H1. Dart 的“原始 JSON 容差比较”不是独立比较，且超差不会令校验失败

文件：`app/tool/verify_pack.dart:120-137`、`:148-167`、`:216-228`。

这里有两个叠加问题：

1. 坐标先与 `(srcValue * 4).round() / 4` 比较；若不相等，立即 `continue`（`:124-127`、`:154-157`）。原始值偏差 `deviation` 和 `tolerances` 只在已经等于这个量化预期之后才计算。于是所谓“原始 JSON 与解码值的独立容差比较”被放在精确量化断言的下游，无法在解码错误时输出完整偏差清单。
2. 在源值有限、两端采用同一最近点取整规则的正常路径上，`actual == round(4v)/4` 后，`|actual-v| ≤ 0.125` 基本是由取整定义保证的。因此当前结构下 `toleranceViolations` 对这类数据几乎必然为空，不能作为“原始值容差另设一道交叉校验”的证据。
3. 即使 `tolerances` 非空，`:216-218` 也只打印错误；没有加入 `failures`，没有设置 `exitCode = 1`。随后只要 `failures` 为空，`:219-228` 仍会打印“✓ 全量逐字段往返等价”并正常退出。这与文件头 `:14-17` 的“任何一条失败即以退出码 1 结束”不符。

`tmp/verify-pack.json:12` 的当前空清单与 `:19` 的空 failures 仍支持“当前产物未报告超差”；打包脚本 `web/tools/app-pack/build-pack.mjs:88-97` 也在编码时对每个原始坐标实际执行了 `> 0.125` 即抛错。因此**这不是说当前 9,574 条数据已经发现超差，而是说 Dart 校验器的这部分断言和失败退出能力不成立**。完整 M1 验收前应把原始值偏差计算移到不受量化相等 `continue` 影响的位置，超差必须计入失败并设置非零退出，再用故障注入证明该门禁会变红。

### H2. 共享 `RandomAccessFile` 的并发误读风险只写在注释里，调用方没有串行化

文件：`app/lib/data/pack_reader.dart:92-114`，尤其是 `:101-103`；调用入口 `app/lib/ui/pack_probe_page.dart:58-69`、`:108-113`。

`setPosition(offset)` 与 `read(length)` 是两个异步步骤。两个并发 `glyphAtOrdinal` 可以在等待期间交错定位，使后一次 `read` 使用另一次调用设置的位置，出现短读、deflate 失败，或在极少数字节恰好可解压时读到错误记录。方案 2.4（`docs/Flutter重写方案.md:81`）已经明确指出这一非原子性；代码注释也重复了“必须由调用方串行化”，但 `PackReader` 没有：

- 请求队列 / 互斥链；
- 每次读取独立句柄；
- 或 `File.openRead(start, end)` 一类按区间独立读取。

`glyphAt` / `glyphAtOrdinal` 的公开文档也没有把“调用方不得并发”列为可执行契约。当前 UI 的 ChoiceChip 可以快速触发多个 `_select`，而 `_reader` 是共享的，所以这不只是未来预取才有的理论入口。此处为静态异步交错判断（E3），本轮未做并发故障注入，不能断言每次快速点击都会复现。

应在读取器内部串行化定位与读取，或改用独立区间流，并增加不同 offset 的 `Future.wait` 并发测试。UI 还应增加请求代次/取消过期响应判断；否则即使 pack 读取已串行化，较早发起的选字请求仍可能最后完成并覆盖用户最后选择的字（`pack_probe_page.dart:62-69` 在 `await` 后没有核对当前选择）。

### H3. “首启装包 → 按码位取字跑通”缺少 PackStore / App 运行证据；M1 ⑤仍未验收

文件：`app/lib/data/pack_store.dart:68-148`；两个命令行工具只引用 `pack_reader.dart`，见 `app/tool/verify_pack.dart:4-5`、`app/tool/self_check_reader.dart:5-6`。

现有全量与负例证据覆盖的是 `PackReader` 和真实/合成 pack 文件，不覆盖：

- rootBundle 读取 assets；
- `_isInstalled` 的首次安装、复用、升级后重装；
- 写入后 sha256 校验失败；
- marker 损坏或合法 JSON 类型错误；
- 临时文件 rename；
- App 沙盒路径与实际生命周期；
- `PackProbePage` 的快速选字和 dispose 行为。

任务卡 `docs/tasks/T-0027-m1-pack-pipeline.md:107` 已如实把真机四段性能列为“未做（E4）”，交接 `docs/handoffs/20261204-doubao-T-0027-m1.md:31-34` 也明确承认没有 App 内运行截图、APK 未重建成功。因此这不是作者隐瞒，而是证据范围必须收紧：

- 可以说“Dart CLI 已能打开并读取生成的 pack，bundle 中已包含五个资源文件”；
- 不能说“首启装包链路已在 App 内跑通”；
- 完整 M1 验收还必须补方案第 5 节⑤要求的真机冷读/热读/解压/对象构造四段数据。

至少应补一次 App 或集成测试形态的首启、二次启动、升级/损坏后重装验证；若暂不补，应把任务结论限定为“M1 ①–④的工具与 CLI 读取器”，不得标记完整 M1 通过。

## 二、建议（可延后，但应记录或排期）

### S1. JS 与 Dart 的负数半数 `round()` 语义不同；当前数据未触发，但格式规则有跨语言隐患

文件：`web/tools/app-pack/build-pack.mjs:71`、`:221-223`；`app/tool/verify_pack.dart:123`、`:152`。

`Math.round()` 对 `-0.5` 向正无穷方向取整（得到 `-0`），Dart `round()` 对半数向远离零方向取整（得到 `-1`）。例如源值 `v = -0.125` 时，`4v = -0.5`：JS 编码为 `0`，Dart 量化预期为 `-1`，解码分别为 `0` 与 `-0.25`。这是语言语义判断（E3），本轮未运行最小实验。

这**不会影响当前 9,574 条产物**：若存在这种精确半数边界，`build-pack.mjs:88-97` 会产生非零偏差并进入 rounded 清单；`tmp/pack-build.json:10-35` 只有 `斃`/`瀉` 的 4 个 1/9 尾数，没有额外的 0.125 偏差项。因此“全量 Dart 比较通过”与现有报告是自洽的。

但方案 2.3 的 `round(4v)` 没有规定 tie 规则。建议明确采用哪一种（若保持 JS 现状，Dart 可用 `(srcValue * 4 + 0.5).floor()` 统一为“半数向 +∞”），并增加正/负 `.125`、`.375` 合成用例，避免以后数据更新时两端不一致。

### S2. 索引只做了长度校验，未验证有序、唯一和实际条目数

文件：`app/lib/data/pack_reader.dart:47-51`、`:59-73`；`app/tool/verify_pack.dart:175-191`、`:195`。

`PackReader.open` 不检查 codepoint 是否严格递增/唯一，而二分正确性依赖这一前提。`verify_pack.dart` 也没有断言 `reader.glyphCount == expectedCount`；相反，`:195` 把 `expectedCount` 直接写进报告的 `indexedGlyphs` 字段。若索引含额外条目或重复 codepoint，而所有源文件仍能找到对应记录，现有正例可能通过，报告却会把“源文件数”误写成“实际索引条目数”。

当前打包脚本按文件生成、排序，且 `idxBytes = 114,898 = 10 + 9,574 × 12`，所以现有产物没有因此出错的证据。建议增加：

- `reader.glyphCount == files.length`；
- 全量 ordinal 遍历或至少 codepoint 严格递增、唯一检查；
- 报告使用真实 `reader.glyphCount`，另列 `sourceGlyphs`；
- 对恶意/损坏索引增加无序、重复、gap 等负例。

### S3. `_isInstalled` 的 marker + 长度只能证明“此前安装过同版本包”，不能证明当前文件内容未变

文件：`app/lib/data/pack_store.dart:92-107`。

marker 中的 sha256 是写入时记录的预期值；再次启动时只与当前 assets 的 meta 字符串比较，并没有重新计算沙盒 pack/idx 的 sha256。因此同长度损坏、截断后补齐或同长度旧内容都可能通过 `_isInstalled`。它也不比较 `format`、`version`、`count`，不过在正常生成的 meta 中这些已由两个哈希间接约束。

在“应用私有沙盒不可被其他普通应用改写、marker 仅作为上次校验完成的凭证”这一前提下，该设计符合方案 2.4“首次校验后写标记，此后直接随机读”的性能取舍；但若需求是“每次启动确认沙盒文件与当前 assets 字节一致”，现有实现不够，必须重新计算实际哈希。另建议捕获 marker 为合法 JSON 但不是 Map 时的 `TypeError`（`:99`），让损坏 marker 稳定走重装路径，而不是让启动页进入错误态。

同一文件的 `:121-122` 正确使用了 `ByteData.offsetInBytes` 和 `lengthInBytes`，没有假定 buffer 起点就是数据起点。`:144-148` 的临时文件与目标位于同一目录，正常 iOS/Android 文件系统上的 rename 替换具备原子性（E3；本轮没有双端进程杀死或断电实测）。它能避免普通中途杀死留下“半包 + 新 marker”，但不承诺断电后的目录项持久性，也没有处理两个 `PackStore.open()` 并发写同一 `.tmp` 的情况。

### S4. `radStrokes` 属于方案明确排除项，但“保留读取位置”的表述与格式定义不清，其他字段也没有 schema 审计

文件：`docs/Flutter重写方案.md:44`、`:75`；`web/tools/app-pack/build-pack.mjs:141-176`；`app/tool/verify_pack.dart:89-95`。

`radStrokes` 一期不打包是方案明文决定，因此**不属于背着方案静默丢字段**。不过：

- 2.3 的字节布局中没有 radStrokes 计数、保留字段或 reserved bytes，`:75` 的“保留其读取位置”无法对应到实际格式；若含义是“二期再加”，建议直接写成“一期不写入、不预留，二期通过版本升级扩展”。
- 打包器和校验器都只读取 `strokes`、`medians`，没有检查每条 JSON 的允许键集合，也没有在报告中记录被忽略字段。未来若出现新的必读字段，仍会被静默丢弃。建议至少统计 `radStrokes` 和未知字段组合并写入报告，或对未知字段直接 fail closed。

### S5. 两处“与方案不符”的说法偏重；统计本身自洽，应称为补充实测边界

文件：`tmp/pack-build.json:6-47`；任务卡 `:59-76`；方案 `:74`。

报告中的算术一致：

- `5,236,362 + 1,258,516 = 6,494,878`；
- 仅 4 个非零偏差，故精确数为 `6,494,874`，精确比例 `0.9999993841300792`，换成百分比为 `99.999938413...%`；
- stroke `[-119, 1023]`、70 个非整数，median `[-96, 1014]`、46 个非整数，均与任务卡一致；
- 4 条 rounded 记录的 `kind` 全是 `median`，与方案“仅 medians 的 4 个值需取整”一致；`tmp/pack-quantize.json` 的 `encoded: 0` 是 `--quantize-only` 不收集 entry 的正常结果，不是 0 条编码成功。

但方案 `:74` 原文只是“stroke 路径也有 `-42` 等负值”，并没有说 stroke 最小值是 `-42`，也没有明确声称 stroke 全为整数。因此 `-119` 和 70 个 `.5` 是对方案未完整记录的实测补充，不足以称为“方案记载错误”。回写时还应把整体编码范围算清：stroke 为 `[-476, 4092]`，median 为 `[-384, 4056]`，两者都远离 int16 边界。

### S6. 自定义字形目录的许可文件 fallback 会“跳过”而不是复制

文件：`web/tools/app-pack/build-pack.mjs:350-357`。

当默认字形目录缺少许可文件、但 `REFS_DIR` 中存在时，`:354` 的条件恒成立（`from` 的 dirname 就是 `GLYPHS_DIR`），随后 `continue` 既没有从 `REFS_DIR` 复制，也没有把该许可计入 `copied`。默认目录的两个文件均存在，且 `tmp/pack-build.json:52-55` 与 `app/assets/pack/` 都证明本次两个许可已复制，所以不影响当前产物；但 `--glyphs-dir/--refs-dir` 链路在替代数据源下可能静默少许可文件。应改为从实际 fallback 路径 `copyFileSync`，或明确报错。

### S7. 构建可复现性和体积单位仍需收尾

- `app/pubspec.yaml:62-65` 要求打包资源目录，但 `.gitignore:69-70` 忽略整个目录；干净克隆没有该目录时不能直接构建。任务卡 `:111` 和交接 `:27-32` 已记录此未决项，但 README 尚无强制前置命令或自动生成步骤。进入 CI/M2 前应关闭。
- 打包脚本以 `10.6 * 1024 * 1024` 作为 10.6 MB 上限（`build-pack.mjs:374`）。当前 `10,895,287 B` 是 10.39 MiB，低于该上限；若“10.6 MB”指十进制 `10,600,000 B`，则已超过约 295 KB。建议把验收文字明确写成 MiB，或统一采用十进制 MB，避免体积验收口径争议。

## 三、“作者声称但证据不足”的项目清单

| 声称 | 评审判断 |
| --- | --- |
| “9,574 条逐字段往返等价” | 对**同一 SVG 解析规则下的量化预期记录**，现有报告支持全量覆盖：计数、opcode、坐标、median 点均有比较，且解码尾部长度也由 `pack_reader.dart:170-172` 检查。但两套解析器共享正则与 `toUpperCase()` 假设（`build-pack.mjs:102-138`、`verify_pack.dart:255-291`），不是对 SVG 路径语义或 HanziWriter 解析器的独立验证；原始 JSON 容差校验另有 H1 盲区。 |
| “报告中的 `indexedGlyphs: 9574`” | 该字段实际来自源文件计数 `expectedCount`（`verify_pack.dart:195`），不是 `reader.glyphCount`。实际 idx 条数可由 idx 字节数和构建报告侧面支持，但该报告字段本身不能作为独立证据。 |
| “10/10 负例通过” | 代码中确有 1 个正例 + 9 个异常用例，且修改点对应 magic、版本、长度、短读、deflate、opcode、尾部、截断等分支；但本轮没有独立运行，项目内也未提供类似 `verify-pack.json` 的原始 stdout/退出码报告。任务卡和交接中的 E1 只能作为作者实测记录接受。`self_check_reader.dart:32` 的“含全部异常分支”是过度概括：未覆盖缺文件、非法 ordinal、未排序索引及全部 PackStore 异常。 |
| 正例覆盖“坐标 1/4 还原” | 该正例使用的坐标全是整数（`self_check_reader.dart:194-206`），只能证明乘 4/除 4 后整数可读，不能在这个用例中证明 `.25/.5/.75` 小数还原。全量 verify 另覆盖真实小数值，因此不影响全量结论，但不应把该点记成 self-check 正例的独立覆盖。 |
| “未收录分支已覆盖” | 只有 `0x1F600` 这一高位未收录样本（`self_check_reader.dart:66`、`verify_pack.dart:190`），没有低端或索引中间 gap 的未命中用例；“返回 null”有覆盖，二分所有未命中路径没有覆盖。 |
| “首启复制 + sha256 + marker 已跑通” | 未见 PackStore 测试、App 运行日志、截图或双端验证；只有代码和 bundle 级证据。交接已如实限定，不能扩大解释。 |
| 方案第 9 节的“32 个非整数坐标字断言”（`docs/Flutter重写方案.md:241`） | 全量比较在覆盖范围上强于固定 32 字清单，但当前报告只给非整数**坐标值**总数，没有 distinct 字数、字表或显式 32 字存在性断言。若该采纳项仍作为独立验收条件，需补清单/计数；若由全量扫描取代，应回写方案说明。 |
| 真机性能验收⑤ | 作者明确标为未做，不属于虚假声称；但它仍是 M1 的未关闭验收项，不能用桌面 macOS JIT 数据替代。 |

## 四、已确认正确的关键点

1. **字节布局一致。** JS 编码（`build-pack.mjs:147-175`）与 Dart 解码（`pack_reader.dart:138-168`）均为 `u16 strokeCount | u16 medianCount`；每笔 `u16 opCount`，每 op `u8 + ARITY × int16`；每段 median `u16 pointCount`，随后交错的 `int16 x, int16 y`。所有 u16/u32/int16 均显式使用 little-endian。opcode `0..4` 与坐标数 `[0,2,2,4,6]` 一致。
2. **索引与压缩记录接口一致。** idx 头为 `BIX2 + u16 version + u32 count`，条目为 `u32 codepoint/offset/length`（`build-pack.mjs:317-326`、`pack_reader.dart:21-24`、`:56`、`:96-99`）；pack 条目是 raw deflate，Dart 使用 `ZLibDecoder(raw: true)`（`:109`），与 `deflateRawSync` 对应。
3. **量化边界当前安全。** `|v| ≤ 1200`、编码后 int16 检查及 `|v-v_enc/4| ≤ 0.125` 均在打包路径执行（`build-pack.mjs:69-99`）。按报告实际极值，编码后最大绝对值为 4092，远离 `-32768/32767`，未发现 int16 溢出漏洞。
4. **打包内部往返不是只验证“能解压”。** `build-pack.mjs:227-254` 比较 stroke/median 数量、op 数、opcode 和每个坐标，并在 `:275-279` 检查 consumed 长度；Dart 全量工具也逐字段比较，且 reader 拒绝记录尾部多余字节。
5. **当前统计与产物大小相符。** 9,574 条、6,494,878 坐标、4 个取整值及 pack/idx 哈希在任务卡、交接、`pack-build.json` 和 `app/assets/pack/pack-meta.json` 之间一致。两个许可文件确实存在于生成资源目录。
6. **安装复制时的 ByteData 视图处理正确。** `pack_store.dart:121-122` 使用 offset/length；读取端 `ByteData.sublistView` 也按视图长度构造。未发现把底层 buffer 多余字节误传给解码器的问题。
7. **默认路径的许可复制已完成。** 除 S6 的自定义目录 fallback 外，默认构建的 `ARPHICPL.TXT`、`SOURCE.txt` 有报告和实际文件双重支持。
8. **未发现密钥、产品业务代码或 scope 越界进入 `e0e6e59`。** 本评审按授权只新增本文件，不修改产品代码或任务卡；任务卡 reviewer 字段仍由流程负责人/Owner 按要求填写。

## 五、放行所需最小补救

1. 修复 H1：原始值容差独立计算，超差计入失败并非零退出；补一个能证明该门禁失败的故障注入或等价单元测试。
2. 处理 H2：串行化/隔离共享句柄读取，并处理 UI 过期选字响应；至少补并发读取验证。
3. 对 H3 明确验收口径：补 PackStore 首启/复用/重装的集成证据，或把当前结论限定为 CLI reader；完整 M1 仍须补真机四段性能数据。
4. S1 的跨语言 tie 规则与 S2 的索引计数/顺序断言建议在数据管线作为长期门禁前一并处理；其余文档、许可 fallback、干净克隆构建和体积单位问题可单列后续小项。

---

# R2 复审（2026-12-04，提交 `cea8edf`）

依据：R1 意见、`cea8edf` 完整 diff、当前实现、更新后的 T-0027/交接，以及 `tmp/verify-pack.json`、`tmp/m1-npm-test-r2.log`。本轮仍未复跑 Dart/Node 测试；`tmp/verify-pack.json:7-21` 记录 `sourceGlyphs=9574`、`indexedGlyphs=9574`、索引严格递增、坐标 6,494,878、failures 为空，`tmp/m1-npm-test-r2.log:1646-1649` 记录 npm 263/263。`git diff --check cea8edf^ cea8edf` 通过。

## R2 结论

**R1 的 H1、H2 已在代码层面闭合，未发现新的硬问题；H3 按“收紧验收口径、不冒充 App 运行证据”的方式处理，可以接受。** 因此本轮对 R2 修复给 **通过**。这不是宣布完整 M1 已全部验收：方案第 5 节⑤的真机四段性能仍为 E4，PackStore 的首启/复用/重装仍无运行时证据，干净克隆构建也仍是已登记未决项。

## 1. H1：已闭合，但“两条判定都执行”应理解为“不会漏判”，不是同时收集两条原因

- `app/tool/verify_pack.dart:52-65` 的 `checkCoord` 在任何量化比较之前无条件计算 `deviation`、更新最大偏差/取整计数，并调用 `Quantize.describeViolation`。原来“量化不等就 `continue`，因而不算原始偏差”的洞已不存在。
- `app/lib/data/quantize.dart:33-41` 先判 `withinTolerance`，超差返回包含“超过容差”的原因；容差内再判精确量化预期，不等则返回“量化预期”原因。因此 `0.3` 偏差会失败，`0.875 vs 1.0` 虽恰在 0.125 容差内，仍会因不等于 `1.0` 的量化预期而失败。
- `verify_pack.dart:57-62` 将任何 violation 加入 `failures`，超差项另入 `tolerances`；`:224-231` 对非空 failures 设置 `exitCode = 1`。所以“只打印、仍 exit 0”的问题也已修复。
- 小的措辞保留：`describeViolation` 超差时在 `quantized(source)` 前提前 `return`，不会同时报告“量化预期不等”。这不构成漏判，因为超差本身已足以失败；但 `quantize.dart:30-32` 的“两条判定……都要执行”更准确的说法应是“两条判定分别覆盖、任一不合格即失败”。
- 新增用例直接验证共享判定函数，且主程序确实调用该函数，足以证明判定逻辑会红；它不是一次篡改真实 pack 后运行 `verify_pack.dart` 并检查进程退出码的端到端故障注入。若以后把 `failures`/退出码接线改坏，单点测试本身不会发现，故端到端 CLI 故障测试可作为后续增强，不阻塞本次放行。

## 2. H2：Future 链与 UI 代次均已闭合；并发记录具备内容区分度

- `pack_reader.dart:108-121` 把 `setPosition`、`read`、inflate 和记录解码整体放入 `_serialized` action；`:124-135` 用 `_tail` 排队。任一 action 的错误在链内被捕获并转给对应 `Completer`，不会把后续 `_tail` 变成错误状态而毒死队列。
- `close()` 在 `:197-201` 先等待调用时的链尾，再关闭句柄，避免已排队读取与 close 竞争。公开文档 `:99-100` 已明确并发安全，不再依赖调用方阅读内部注释后自觉串行化。
- `pack_probe_page.dart:30-45`、`:65-84` 为选字增加单调代次，await 后同时检查 `mounted` 和 token；`dispose` 递增 token 并关闭 reader。旧请求即使最后完成，也不能覆盖当前选择。
- 并发 fixture（`self_check_reader.dart:154-182`、`:309-347`）构造了 40 条记录，第 i 条首笔 M 的 x/y 为 `10i`，因此每条记录的**解压内容**不同；200 个并发请求后按请求 ordinal 检查 `x == 10i`。若共享句柄发生错位并读到另一条可解码记录，x 通常会变成另一个 10 的倍数；若从记录中间读取，则通常表现为短读或 deflate/结构异常。因此该构造有能力暴露串位，不是“所有记录相同、读错也看不出来”的假并发测试。
- `glyph.codepoint != 0x4E00 + ordinal`（`:171`）是冗余断言：`Glyph.codepoint` 来自当前索引 entry 和 `_decodeGlyph` 的参数，并非记录内部字段，所以它不能独立证明没有读错记录。真正提供内容区分能力的是唯一坐标 x。
- 未提供“同一测试在修复前实现上必然失败”的 A/B 日志，故严格说它证明了当前实现通过且构造上可检测错位，没有独立证明旧代码下的失败率。考虑到旧实现的非原子性已由方案明确，且当前队列实现静态正确，这不影响 R2 放行；若要把该测试作为回归门禁的强证据，可补一次旧实现对照运行。

## 3. S3：保留“marker + 长度”的理由可以接受，但必须保留其安全边界

`pack_store.dart:92-107` 没有在每次启动重算 10.4 MiB SHA-256，这一取舍在当前前提下合理：首次安装及 assets 更新时已经实际回读并校验哈希，marker 表示“上次完整安装成功”，之后启动只做版本匹配和长度检查，可避免把整包读取与纯 Dart 哈希计算重新放到每次冷启动路径上。方案 2.4 的目标是首启后直接随机读；将哈希改成每启必算会增加确定的 I/O 与 CPU 成本，而其收益仅是发现私有沙盒内的同长度篡改/损坏。该性能判断目前仍属 E3，尚无真机 benchmark，因此不应写成已量化的收益。

接受的边界是：

- 它不提供“当前沙盒内容与 assets 逐字节一致”的强证明，也不能发现同长度损坏；若以后有完整性、防篡改或云备份恢复校验需求，应重新计算哈希或增加读取失败后的重装。
- 当前 iOS `Info.plist` 未见 `UIFileSharingEnabled` / `LSSupportsOpeningDocumentsInPlace`，没有发现显式开放 Documents 文件共享的配置；Android 应用私有目录的实际路径与备份行为未在本轮验证。若未来开启文件共享或把目录移到外部存储，此前提需重评。
- R1 建议的“合法 JSON 但非 Map 时的 TypeError 也回退重装”仍只是健壮性建议，不是本次硬门槛。
- 任务卡 `:696` 和交接 `:36` 称“已在代码注释写明这一前提”，但 R2 未修改 `pack_store.dart`，`:92-93` 仍只有旧的 mtime 注释。理由实际写在任务卡和本评审中，代码内说明尚未落地。建议后续补一行“marker 只证明上次安装，不做每启完整性哈希”，避免代码读者误判。

## 4. 其余处置与残留事项

- **S1 已闭合。** Node `encodeFixed` 为 `Math.floor(4v + 0.5)`，Dart `Quantize.encode` 为 `(v * 4 + 0.5).floor()`；二者均为“半数向 +∞”。现有数据没有负半格 tie，且产物哈希保持 `43d897…fac80`、`ea5823…140c` 与 R1 一致，和“只统一预期/实现表述、不改当前字节”的说法相符。`self_check_reader.dart:123-130` 覆盖 ±0.125、±0.375。
- **S2 已闭合。** `verify_pack.dart:162-176` 检查严格递增、唯一及索引数等于源文件数；`:198-200` 分别报告 `sourceGlyphs` 与真实 `reader.glyphCount`，并有 `indexStrictlyIncreasing`。遇到首个逆序会 break，属于失败即停止，不影响正常数据的全量检查。
- **S4/S5/S6/S7 已按任务卡处置。** `radStrokes` 明确为 v1 不预留、二期升版；统计措辞改为补充边界；许可 fallback 从实际存在路径复制；体积上限明确为 MiB/KiB。`radStrokes` 9,018/9,574 字是作者新报告的实测数，当前 `tmp/pack-build.json` 没有对应字段统计，本轮未独立复扫确认。
- **记录小瑕疵（不阻塞）：** 交接和任务卡的“15 条”分类遗漏了新增的无序索引 `_expectOk` 样本（`self_check_reader.dart:111-121`）；原有“含全部异常分支”字样（`:33`）仍偏满。后续可把分类改为“原 10 条 + 无序样本 1 条 + 量化/容差/门禁 3 条 + 并发 1 条”，并将“全部异常分支”改成“所列异常分支”。
- **完整 M1 的遗留不变：** 真机冷读/热读/解压/对象构造四段（⑤）仍未做；PackStore 安装、复用、升级/损坏重装仍需 App 或集成测试证据；干净克隆须先执行 `npm run pack:glyphs` 的前置尚未自动化或写入 README；方案 2.3 的边界、tie、MiB/KiB、radStrokes 说明仍待回写。R1 提到的“32 个非整数坐标字”distinct 字表也仍未单列；若确认由全量比较取代，应在方案中同步说明。
