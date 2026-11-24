# 方案：字符能力系统（字形 / 笔画名 / 读音 / 音频）

- 状态：proposed，待独立评审
- 作者：Doubao/doubao
- 日期：2026-11-24
- 范围：Web、iOS、Android 共用数据与运行时；`record/` 录音流程
- 目标：把「字形、笔画名、读音、音频」四类能力纳入统一契约，系统性消除字符级断层
- 不在本方案内：新增字体、改变笔顺引擎、改变录音格式、引入在线词典运行时

## 1. 当前状态：已有单字修复，不等于系统解决

「膽」目前已被两层点修复覆盖：

- `src/engine/recognition/corrections.js` 为「膽」补了 17 笔名称；
- `src/web/character-info.js` 在 `cnchar` 无有效结果时，用 canonical 唯一映射兜底到 `dǎn`；
- `src/web/character-readings-fallback.json` 是兜底映射的载体。

当前应用里「膽」已能显示 `dǎn`、17 笔名称并播报笔画。这个事实不能证明系统已经解决：

- 兜底映射逐字生成，没有来源、置信度或复核状态；
- 笔画名 correction 是手工表，下一批字仍要逐字补；
- 没有全量覆盖报告，无法知道还剩多少字会复现同类问题；
- `src/data/character-store.js` 接受等长含 `null` 的名称数组，但把“全空”和“混合缺名”都标成 `partial`，没有 `unresolved` 区分；
- `src/playback/controller.js` 只抑制“全部名称缺失”的逐笔警告，混合缺名仍会逐笔提示。

当前 9574 字的实测基线（2026-11-24，E1）：

| 能力 | 完整 / 单值 | 部分 / 多值 | 未解析 |
|---|---:|---:|---:|
| 笔画名称 | 5565 | 1247 | 2762 |
| 读音 | 6589（单读音） | 919（多读音） | 2066 |

教材 2983 字另有单独基线：笔画音频完整 2983；读音音频完整 2940、部分 18、无音频 25（见 `docs/读音资源覆盖检查-2026-11-11.json`）。不能把“教材笔画音频完整”概括成“四项能力完整”。

后续验收不再用「膽」证明新增能力；「膽」改为防回退用例。新增能力用当前确实未解析的字验证，例如「學」「體」：当前 `getStrokeNames` 与 `characterReadings` 都返回空。

## 2. 根本原因

1. **覆盖率不一致**：字形库覆盖 9574 字；笔画名和读音依赖 `cnchar`，覆盖面更窄；三者没有共同字符清单。
2. **没有字段级能力契约**：页面分别查字形、名称、读音，任一处失败就显示“暂缺”，没有“可用 / 部分 / 未解析”和“已复核 / 临时 / 待复核”的正交状态。
3. **缺少“字 → 音节”桥接**：音频按音节存储，字符页按字符查询；`dǎn` 有录音不等于「膽」能播。现有 695 条兜底映射只是桥接的临时版本，不是完整读音表。
4. **补数据靠逐字硬编码**：`corrections.js` 和单字 fallback 没有来源、版本、复核人和逐笔裁定，无法批量维护。
5. **验收只覆盖教材字**：2983 字全绿不能证明 9574 字可用；没有逐字基线，缺口只能等用户截图发现。

## 3. 方案总览

增加一个逻辑上的“字符能力”层，不替换现有字形库和音频目录：

```text
字符（Unicode / 字形）
├─ glyph：笔画数、路径、glyphSha256、字库版本
├─ strokeNames：与笔画数等长的数组（未知位为 null）
│  ├─ availability：complete / partial / unresolved
│  └─ review：verified / provisional / pending
├─ readings：全部候选 + 来源 + 复核状态
│  ├─ availability：resolved / unresolved
│  └─ ambiguity：single / multiple
├─ audio：读音 ID 集合；笔画名 ID 集合
│  ├─ audioAvailability：available / missing / not-applicable
│  └─ audioReview：逐音频项 pending-listening / verified / not-applicable
└─ sourceVersions：各数据源版本/哈希
```

实现上采用**稀疏覆盖层 + 构建期全量基线**：

- 运行时只加载需要补充的字符，避免 9574 字全量包；
- 构建期生成逐字符基线、覆盖计数和缺口清单，用于评审与门禁；
- 旧目录、旧 schema 不变，新增层只做补充。

## 4. 合并规则（字段级，不是整字优先级）

读音和笔画名分别定义，不共享一个笼统的“覆盖层优先”。

### 4.1 读音

```text
已复核读音 > 权威读音 > cnchar 有效候选 > canonical 唯一临时映射 > 未解析
```

- `cnchar` 返回多个合法候选时全部保留，页面显示多读音；不得为了“有一个值”强行选一个。
- `cnchar` 返回字符自身或非拼音时，视为无有效候选。
- canonical 唯一映射只能标 `provisional`；多读音歧义不进入兜底。
- `readingState` 只表示“有没有候选”，不表示“是否已审音”：
  - `resolved`：至少 1 个候选；
  - `unresolved`：0 个候选；
  - `ambiguity`：`single` / `multiple` / `none`；
  - `resolved` 时只能是 `single` 或 `multiple`；`unresolved` 时必须为 `none`；
  - 每个候选单独带 `review: verified | provisional`。
- 教材/课程需要单一读音时，由教材层过滤，不污染字符层全部候选。

### 4.2 笔画名称逐索引真值表

笔画名必须按索引合并，不能整字替换：

| `cnchar` 该位 | 覆盖层该位 | 结果 |
|---|---|---|
| 有效、无歧义 | 无 | 采用 `cnchar`，review=`provisional`，source=`cnchar` |
| 有效、无歧义 | `accepted` | 采用覆盖层名称，review=`verified`，source=覆盖层 |
| 有效、无歧义 | `provisional` | 采用覆盖层名称，review=`provisional`，source=覆盖层 |
| 有效、无歧义 | `pending` | 拒绝该覆盖配置；`pending` 只允许用于 `cnchar` 歧义或缺失位 |
| 歧义或缺失 | `accepted` | 采用覆盖层名称，review=`verified` |
| 歧义或缺失 | `provisional` | 采用覆盖层名称，review=`provisional` |
| 歧义或缺失 | `pending` | `null`，review=`pending` |
| 歧义或缺失 | 无 | `null`，review=`pending` |

聚合：

- 全部非空：`availability = complete`；
- 部分非空：`availability = partial`；
- 全部为空：`availability = unresolved`。

规则：

- 手工复核可以覆盖 `cnchar` 的“格式有效但内容错误”项；覆盖项必须带来源和复核记录。
- `pending` 不允许新增可播名称；已有版本中已存在的名称只能通过一次明确的基线重分类转为 `provisional`，不能静默改状态。
- 不从几何路径推断名称；`横撇` 与 `横钩` 必须由来源或复核裁定。
- 繁体字不从简体字直接继承名称；`膽` 17 画、`胆` 9 画，不能整体复制。

## 5. 运行时状态与部分数据契约

### 5.1 状态枚举

| 字段 | 状态 | 页面表现 | 播放行为 |
|---|---|---|---|
| 读音 | `resolved / single` | 显示读音按钮 | 有音频可播 |
| 读音 | `resolved / multiple` | 显示全部候选 | 每个有音频的候选可播 |
| 读音 | `unresolved` | “读音待补” | 不阻断笔画 |
| 笔画名 | `complete` | 逐笔显示名称 | 按名称播音频 |
| 笔画名 | `partial` | 已知笔显示名称，未知笔“名称待核验” | 有名称的笔可播，未知笔静默 |
| 笔画名 | `unresolved` | 整字“名称待核验” | 动画继续，不逐笔弹警告 |
| 音频 | `partial` | 只禁用缺失项 | 不把整字判为失败 |
| 音频 | `available / pending-listening` | 可播放，但标“待听审” | 不宣称已审 |
| 音频 | `missing / not-applicable` | 禁用该按钮/该笔静默 | 不把整字判为失败 |

### 5.2 `partial` 的具体格式

覆盖层的 `strokeNames` 必须是完整长度数组；`strokeNameMeta` 是**稀疏数组**，只记录覆盖项，每个元素必须有唯一 `index`：

```json
{
  "glyphSha256": "<字形文件哈希>",
  "strokeCount": 17,
  "strokeNames": ["撇", "横折钩", "横", "横", "撇", "横撇", "横", "撇", "撇", "点", "点", "横", "横", "横", "竖", null, "横"],
  "strokeNameStatus": "partial",
  "strokeNameMeta": [
    { "index": 0, "raw": "撇", "normalized": "撇", "decision": "accepted", "source": "moe-v1", "review": "R-001" },
    { "index": 15, "raw": "横撇/横钩", "normalized": null, "decision": "pending", "source": "moe-v1", "review": null }
  ]
}
```

校验：

- `index` 唯一、落在 `0..strokeCount-1`；
- `accepted/provisional` 必须有规范化非空名称和复核引用；
- `pending` 的 `normalized` 必须为 `null`；
- 覆盖项对应的最终数组位置必须与 `decision` 一致；字典来源位置不需要 meta，但必须能追溯到 `source=cnchar`；
- 未知 `strokeNameStatus` 直接拒绝加载；
- `strokeNameStatus` 必须由最终名称数组推导，并与声明值一致，不能由覆盖层自行声明；
- `glyphSha256` 或 `strokeCount` 变化时，复核记录失效，重新确认索引。

### 5.3 现有 `partial` 状态迁移

- 全部 `null`：`unresolved`，不标 `partial`。
- 混合 `null`：`partial`，只播已知名称。
- 播放层对 `partial` 只显示一次汇总提示，不逐笔设置 `audioWarning`。
- 已知笔必须实际调用 `prepare`；未知笔不得调用 `prepare`；整字只汇总提示一次。

### 5.4 禁止行为

- 不把 `null`、`undefined`、空字符串拼进用户文案。
- 不因某一笔缺名中断整字动画。
- 不对同一缺失在每一笔重复弹黄色警告。
- 不用“暂缺”同时表示缺名称、缺读音、缺音频三种不同状态。

## 6. 数据来源与复核模型

### 6.1 笔画名称

- 数据集层记录 `id`、版本、授权、覆盖字符数、来源 URL/文件哈希。
- 每个字符的复核记录强制包含 `glyphSha256`、`strokeCount`、原始候选、归一化结果和复核人。
- 数据集或字形哈希变化时，逐字复核失效，需重新确认。
- 第 6 笔这类“横撇/横钩”的歧义，原始候选必须保留；`pending` 只能输出 `null`。
- 「膽」迁移时不能默认把其余 16 笔升为 `verified`：现有 correction 整行标注待复核，迁移后 17 位统一 `review=provisional`、`source=legacy-correction`。索引 5（界面第 6 笔）为 `横撇`，对应笔画音频 `stroke-59965e2093f7`；复核完成前不得标 `verified`。
- 现有 `tools/prepare-stroke-corrections.mjs` 强制要求 `cnchar` 原始名称数组存在且逐笔匹配，不能直接承接整字缺行的繁体来源；阶段 2 需要单独的导入与复核生成路径，不能默认复用教材 correction 生成器。

### 6.2 读音

- `docs/拼音音节合成列表.json` 是按音节、每项最多 8 个例字的数据，不能当作完整的“字 → 全部读音”关系。
- 现有 `src/web/character-readings-fallback.json` 的 695 条映射迁移为 `canonical-example` / `provisional`，保留但不冒充权威。
- 新映射从固定版本的上游逐字读音数据生成，保留全部候选、声调、来源和版本哈希。
- `readingState` 和 `review` 分离；`provisional` 可显示、可播，但不标“已审音”。

### 6.3 录音与 `record/`

`record/` 继续按音节录音，导出 manifest 不变：

- `reading` 仍是音节；
- `file`、`durationMs`、`mimeType`、`createdAt` 不变；
- 不新增“每字一份录音”，避免同一音节重复录制。

新增的是“字 → 音节”映射；`record/` 不需要改协议。`dǎn` 已有 `0224_dǎn.m4a` 和 `reading-f66f26d3267c`，缺的是映射，不是录音。

## 7. 构建期基线与门禁

构建脚本扫描 9574 个合法字形字符，生成逐字符基线，不只输出聚合计数：

```json
{
  "schemaVersion": 1,
  "generatedAt": "2026-11-24",
  "glyphManifest": { "version": "2.0.1", "sha256": "..." },
  "sources": { "cnchar": "x.y.z", "pinyinData": "commit", "strokeSource": "id/version" },
  "characters": {
    "學": {
      "glyphSha256": "...",
      "strokeCount": 16,
      "strokeNameState": "unresolved",
      "readingState": "unresolved",
      "ambiguity": "none",
      "strokeNameDetails": [
        { "index": 0, "name": null, "review": "pending", "source": "none", "audioId": null, "audioReview": "not-applicable" },
        { "index": 1, "name": null, "review": "pending", "source": "none", "audioId": null, "audioReview": "not-applicable" },
        { "index": 2, "name": null, "review": "pending", "source": "none", "audioId": null, "audioReview": "not-applicable" },
        { "index": 3, "name": null, "review": "pending", "source": "none", "audioId": null, "audioReview": "not-applicable" },
        { "index": 4, "name": null, "review": "pending", "source": "none", "audioId": null, "audioReview": "not-applicable" },
        { "index": 5, "name": null, "review": "pending", "source": "none", "audioId": null, "audioReview": "not-applicable" },
        { "index": 6, "name": null, "review": "pending", "source": "none", "audioId": null, "audioReview": "not-applicable" },
        { "index": 7, "name": null, "review": "pending", "source": "none", "audioId": null, "audioReview": "not-applicable" },
        { "index": 8, "name": null, "review": "pending", "source": "none", "audioId": null, "audioReview": "not-applicable" },
        { "index": 9, "name": null, "review": "pending", "source": "none", "audioId": null, "audioReview": "not-applicable" },
        { "index": 10, "name": null, "review": "pending", "source": "none", "audioId": null, "audioReview": "not-applicable" },
        { "index": 11, "name": null, "review": "pending", "source": "none", "audioId": null, "audioReview": "not-applicable" },
        { "index": 12, "name": null, "review": "pending", "source": "none", "audioId": null, "audioReview": "not-applicable" },
        { "index": 13, "name": null, "review": "pending", "source": "none", "audioId": null, "audioReview": "not-applicable" },
        { "index": 14, "name": null, "review": "pending", "source": "none", "audioId": null, "audioReview": "not-applicable" },
        { "index": 15, "name": null, "review": "pending", "source": "none", "audioId": null, "audioReview": "not-applicable" }
      ],
      "readingDetails": [],
      "readingAudioIds": [],
      "strokeAudioIds": []
    },
    "亟": {
      "glyphSha256": "...",
      "strokeCount": 8,
      "strokeNameState": "partial",
      "readingState": "resolved",
      "ambiguity": "multiple",
      "strokeNameDetails": [
        { "index": 0, "name": null, "review": "pending", "source": "none", "audioId": null, "audioReview": "not-applicable" },
        { "index": 1, "name": "竖钩", "review": "provisional", "source": "cnchar", "audioId": "stroke-7eba1915dccd", "audioReview": "pending-listening" },
        { "index": 2, "name": "竖", "review": "provisional", "source": "cnchar", "audioId": "stroke-b86568089d7c", "audioReview": "pending-listening" },
        { "index": 3, "name": "横折", "review": "provisional", "source": "cnchar", "audioId": "stroke-999eeceff4ed", "audioReview": "pending-listening" },
        { "index": 4, "name": "横", "review": "provisional", "source": "cnchar", "audioId": "stroke-f8c6e3e86baa", "audioReview": "pending-listening" },
        { "index": 5, "name": null, "review": "pending", "source": "none", "audioId": null, "audioReview": "not-applicable" },
        { "index": 6, "name": "点", "review": "provisional", "source": "cnchar", "audioId": "stroke-08dddeac1319", "audioReview": "pending-listening" },
        { "index": 7, "name": "横", "review": "provisional", "source": "cnchar", "audioId": "stroke-f8c6e3e86baa", "audioReview": "pending-listening" }
      ],
      "readingDetails": [
        { "value": "qì", "review": "provisional", "source": "cnchar", "audioId": "reading-8d079d65ada2", "audioReview": "pending-listening" },
        { "value": "jí", "review": "provisional", "source": "cnchar", "audioId": "reading-65fa8071f694", "audioReview": "pending-listening" }
      ]
    }
  },
  "summary": {
    "strokeNames": { "complete": 0, "partial": 1, "unresolved": 1 },
    "readings": { "resolved": 1, "unresolved": 1 },
    "audio": { "readingCharactersWithAudio": 1, "strokeCharactersWithAudio": 1 }
  }
}
```

基线字段规则：

- `strokeNameDetails` 是**稠密数组**，长度等于 `strokeCount`，第 n 项即索引 n，且每项 `index` 必须等于 n；不允许稀疏或跳位。
- `readingDetails` 按候选稳定排序，`value` 唯一；路径按读音值定位，不按下标。
- `audioReview` 只存在逐项（每个 `readingDetails` / `strokeNameDetails`），与 `audioId` 一一对应；不设字级汇总值。
- `audioId === null` 时 `audioReview` 必须为 `not-applicable`；`audioId` 非空时只能是 `pending-listening` 或 `verified`。
- `audioAvailability` 由 `audioId` 推导（非空=`available`，空=`missing/not-applicable`），不单独存储。
- 门禁比较逐项 `audioReview`，不能用字级汇总抵消逐项回退。
- `summary.audio.readingCharactersWithAudio` / `strokeCharactersWithAudio` 统计**字符数**（该字至少一个读音/已知笔音频），不是音频 ID 数；其余汇总计数均为字符数。

门禁规则：

- 键空间固定为 9574 个合法字形字符；不因新增/移除字符改变分母。
- 逐字输出 `added / regressed / changed`；`added` 只用于基线中不存在的新字符（当前为 0）。
- 默认禁止以下回退：
  - `complete → partial/unresolved`；
  - `partial → unresolved`；
  - `resolved → unresolved`；
  - 读音候选数量减少，或被未经复核的候选替换；
  - 已有笔画音频 ID 或读音音频 ID 丢失；
  - `verified → provisional/pending`。
- 允许“带证据的纠错降级”：必须提供 `approvedChanges`，按精确字段路径批准，不能按整字放行：

```json
{
  "approvalId": "AP-001",
  "baselineBeforeSha256": "...",
  "baselineAfterSha256": "...",
  "glyphManifestSha256": "...",
  "sourceVersions": { "cnchar": "x.y.z", "strokeSource": "id/version" },
  "changes": [
    {
      "character": "亟",
      "field": "strokeNameDetails[index=1]",
      "before": {
        "index": 1, "name": "竖钩", "review": "provisional", "source": "cnchar",
        "audioId": "stroke-7eba1915dccd", "audioReview": "pending-listening"
      },
      "after": {
        "index": 1, "name": null, "review": "pending", "source": "none",
        "audioId": null, "audioReview": "not-applicable"
      },
      "reason": "假设复核否决该位，仅用于演示审批格式",
      "reviewer": "R-002",
      "source": "moe-v1",
      "singleUse": true
    }
  ]
}
```

- 上例 `before` 逐字复制本节基线 `亟.strokeNameDetails[1]`，因此是可重放 diff；`after` 是假设复核结论，不表示真实数据已变更。
- 审批分两种粒度：记录级 `strokeNameDetails[index=N]`、`readingDetails[value=xxx]`；字段级 `.name|review|source|audioId|audioReview`。
- 记录级 `before/after` 是完整对象；门禁逐叶比较，所有变化的叶子必须落在 `before/after` 对应值内，且不得出现未声明的叶子变化。
- 字段级 `before/after` 是被寻址叶子的完整旧值/新值；删除名称时 `after=null`。
- 记录级审批通过后，`after` 必须能独立通过 schema 校验；示例中索引 1 的 `name/review/source/audioId/audioReview` 同步变更，门禁不能只按 `.name` 放行，也不能把其他索引或字段纳入该审批。
- `before/after` 必须与基线 diff 完全一致；哈希或数据源版本不匹配时拒绝。
- 审批一次性使用，不能覆盖其他字符或后续数据版本。
- 报告进入 CI 产物与 `docs/验收记录/`；现有 `package.json` 没有 `capabilities:check`，阶段 1 新增。

## 8. 实施阶段

### 阶段 0：盘点，不改业务代码

产出逐字符能力矩阵（9574 字），按简/繁、常用/生僻分类缺口，列出 Top N；确认现有 2983 教材字、2940 读音音频的边界。

退出条件：能回答“还剩多少字、缺哪一类、优先补哪些”。

### 阶段 1：契约与门禁

- 定义覆盖层 schema、字段级合并真值表、状态枚举；
- 新增只读解析器，不接新数据；
- 加逐字基线报告与 diff 门禁；
- 保留旧 `corrections.js`，逐步迁移；迁移一个验证一个。

退出条件：现有已完整字符零回归；无数据时安全退化为 `unresolved`。

### 阶段 2：数据补齐

阶段 2 开始前，在任务卡中固定目标清单和逐能力目标；最低目标包含：

| 目标字 | 笔画名 | 读音 | 音频 |
|---|---|---|---|
| 學 | 16/16 完整 | `xué` 单值，provisional | 读音 + 16 笔，可解析（pending-listening） |
| 體 | 23/23 完整 | `tǐ` 单值，provisional | 读音 + 23 笔，可解析（pending-listening） |
| 亟 | 保持 8 位、2 位 null，`partial`（作为部分数据夹具，不作为补齐目标） | `qì` / `jí` 多候选，provisional | 两条读音音频；6 个已知笔音频可解析，索引 0/5 的 `audioId=null`、`audioReview=not-applicable` |

目标集合之外的字符只进入缺口清单，不计入完成量。`膽` 第 6 笔按 6.1 处理：原始“横撇/横钩”歧义记录为 `pending`；为保留当前发布名称，本次通过显式基线重分类输出 `横撇 / provisional`，与 CAP-F4 和验收一致。

退出条件：目标表逐项达到上表状态；`partial` 不冒充 `complete`；遗留项有清单和责任人。

### 阶段 3：UI 与音频

- 按状态显示，不再统一“暂缺”；
- 缺名称时动画继续，不逐笔弹警告；
- 缺音频时只禁用对应按钮；
- 保留“名称待核验”的可访问提示；
- 完成 `unresolved` / `partial` 状态区分、已知笔实际播放、未知笔不 `prepare`、整字一次汇总提示；
- 覆盖 `CharacterStore` 的等长含 null 契约和 `PlaybackController` 的 partial 行为。

退出条件：`partial` / `unresolved` 两类夹具都能播放、提示和降级。

### 阶段 4：多端发布

- Web、iOS、Android 共用覆盖层与解析器；
- Web 先验收，再同步 iOS/Android；
- 三端执行同一组共享夹具（见第 9 节）；
- 原生包执行 `npm run app:sync && npm run app:audio:check && npm run capabilities:package:check`；`app:audio:check` 只证明音频资源完整，不能证明覆盖层存在或一致；
- 新增 `capabilities:package:check`：校验 `dist-app` 与 `ios/App/App/public`、Android Web 资产中的覆盖层清单、逐文件哈希、schema 版本；缺文件、哈希不符或 schema 不合法即失败；
- 覆盖层与解析器必须由原生运行环境执行共享夹具，不能用音频包检查代替；
- 每端验收命令写入任务卡，不依赖人工记忆。

## 9. 共享功能夹具

所有平台使用同一组 ID 和预期；测试数据版本化存放在 `test/fixtures/character-capabilities/`。

| ID | 输入 | 预期 |
|---|---|---|
| CAP-F1 | 學 | 读音 `xué`（provisional）；名称 16/16；读音音频 + 16 笔音频可解析；逐项 `audioReview=pending-listening` |
| CAP-F2 | 體 | 读音 `tǐ`（provisional）；名称 23/23；读音音频 + 23 笔音频可解析；逐项 `audioReview=pending-listening` |
| CAP-F3 | 亟 | 名称 8 位、2 位 null，`partial`；`qì` / `jí` 多候选（provisional）；6 个已知笔音频可解析且 `pending-listening`，索引 0/5 的 `audioId=null`、`audioReview=not-applicable`；已知笔调用 `prepare`，未知笔不调用；整字一次汇总提示 |
| CAP-F4 | 膽 | `dǎn`（provisional）；17 位名称统一 `provisional`；17 笔音频；索引 5（界面第 6 笔）`横撇`，不宣称已审 |
| CAP-F5 | 侷 | 读音 `jú` 但无读音音频；名称 `unresolved`；只禁用读音按钮，不阻断笔画 |
| CAP-F6 | 合成覆盖层 | 未知 `strokeNameStatus`、重复/越界 index、meta 与数组矛盾：加载拒绝，UI 不出现半成品 |

执行入口：

- Web：`npm run test:fixtures` + 浏览器实测截图/状态；
- iOS：XCTest/XCUITest 仅在签名可用时执行，记录自动化结果与真实设备观察的区别；
- Android：instrumentation + WebView JS fixture，不能只检查 package name；
- 资源：`npm run app:audio:check` 检查包内资源 ID、数量、字节。

## 10. 验收标准

功能：

- 「膽」防回退：`dǎn`、17 笔名称、17 个音频可解析；17 位统一 `provisional`，索引 5 为 `横撇`，不宣称已审；
- 「學」「體」从 `unresolved` 变为第 8 节目标状态；
- 「亟」保持 `partial`，8 位含 2 位 null；已知笔可播、未知笔静默、整字一次提示；
- 多音字不被兜底强行选一个读音；`侷` 缺音频只禁用对应按钮；
- 音频“可解析/可播放”与“已听审”分开验收：`pending-listening` 不得写成 `verified`。

数据：

- 覆盖层 `strokeNames` 长度等于笔画数；
- meta index、decision、normalized 三者一致；
- 每个读音候选有来源与状态；
- `audioReview` 独立于音频可用性；`pending-listening` 不得因“可播放”自动升级；
- 不出现 `null` 作为用户文案；
- 旧 `docs/拼音音节合成列表.json`、`resources/reading-audio-v2-catalog.json`、`pinyin-record` manifest 格式不变。

回归：

- `npm test` 全绿；
- `npm run resources:check` 通过；
- `npm run audio:strokes:check` 严格模式通过；
- `npm run app:sync && npm run app:audio:check && npm run capabilities:package:check` 通过；
- 新增 `capabilities:check` 逐字 diff 通过；
- Web、iOS、Android 共享夹具结果一致。

## 11. 兼容性与回滚

- 新增文件是附加层，不替换旧目录；旧字段不删除、不改名。
- 字段级合并保留旧行为：有覆盖时按索引覆盖；无覆盖时使用 `cnchar`；没有有效数据才进入兜底。
- 覆盖层可整体移除，回滚到当前点修复行为；不需要回滚录音或音频资源。
- 现有 695 条 fallback 迁移为 `provisional` 后保留，避免一次切换造成大面积回退。
- 运行时读取失败退化为 `unresolved`，不允许抛出中断页面。

## 12. 风险与待决策

| 风险 / 决策 | 说明 | 建议 |
|---|---|---|
| 繁体笔画名数据源 | 公开网站适合抽样，不适合作为批量权威源 | 先确认可用数据集与授权，再进入阶段 2 |
| `膽` 第 6 笔 | 来源写作“横撇/横钩”，现有 correction 整行待复核 | 17 位统一 `provisional`；索引 5 保留 `横撇`，复核后再升 `verified` |
| 多音字展示 | `cnchar` 候选可能多于教学口径 | 字符层显示全部候选，教材层另设过滤 |
| 包体积 | 全量能力表过大 | 运行时只放稀疏覆盖层，全量基线留在构建产物 |
| 复核成本 | 繁体/生僻字量大 | 先做指定目标集，剩余进入可见 `unresolved` 队列 |
| 现有 695 条临时映射 | 来源不完整、无逐项状态 | 全部降级为 `provisional`，再按权威数据替换 |

## 13. 非目标

- 不把几何路径自动推成笔画名称。
- 不用简体字笔画名直接覆盖繁体字。
- 不为每个字重复录制同音节音频。
- 不在本方案中改动笔顺引擎或字形数据格式。
- 不把“暂缺”统一改成“暂无数据”了事；必须区分能力类型。
