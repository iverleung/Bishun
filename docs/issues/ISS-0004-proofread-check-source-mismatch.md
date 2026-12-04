---
id: ISS-0004
title: proofread-textbooks.py --check 在默认与备份路径下均失败（一年级上册 row 49）
status: fixed
severity: major
affected:
  - web/tools/proofread-textbooks.py
  - data/resources/textbooks/proofread-corrections.json
introduced_in: ""
resolved_in: 1cb2910
regression_test: ""
---

## 现象与复现 (Symptoms)

在仓库根执行以下任一条命令都会失败（E1，2026-12-04）：

```bash
python3 tools/proofread-textbooks.py --check
python3 tools/proofread-textbooks.py --check --refs-dir /Users/iver/Backups/bishun-refs-20261204
```

失败点相同：

```text
File "tools/proofread-textbooks.py", line 217, in proofread   # R1 前为 215
    raise ValueError(f"{name} row {x['row']}: source lesson/type mismatch")
ValueError: 一年级上册 row 49: source lesson/type mismatch
```

## 根因分析 (Root Cause)

**已定位（2026-12-05）**：`contexts()` 识别课次数字的正则要求数字后必须跟空白或汉字，
而版面里的课次是独立单字符 span，后面没有字符，于是不匹配。完整推导与修复见文末
「根因与修复」一节。

- 错误发生在 `proofread()` 的表格行比对阶段（`sourceLesson` / `sourceType` 与 XLSX 行不一致），早于 `sourceHashes` 输出与 `--check` 比对，与 `refs/` 物理位置无关。
- 用 `git show HEAD:tools/proofread-textbooks.py` 的原版脚本（置于仓库根下一层，`ROOT` 解析一致）复现同一错误，说明**不是 T-0024 引入的回归**，而是 HEAD 既有的失败。

## 影响 (Impact)

- 该脚本当前无法产出也无法校验校对结果；`sourceHashes` 哈希链的可验证性只剩静态比对。
- 不影响 Web 构建、`npm test`、`resources:check`。

## 后续 (Next)

**已定位并修复（2026-12-05），详见下节。**

- 该阶段 `expected` 直接读当前 XLSX、`src` 来自 PDF，**不读 corrections**；应先做两件事：① 比对当前 XLSX/PDF 的 SHA-256 与 corrections 的历史 `sourceHashes`，区分“源文件变化”与“解析回归”；② 最小复现 row 49 的 `sourceType`/`sourceLesson` 与页码范围差异。
- 定根因后再决定修解析逻辑或更新源数据；若改源，才需要重生成 corrections 与 12 册公开 JSON。

## 根因与修复 (Resolution)

**根因（E1）**：`contexts()` 识别课次数字的正则要求数字后必须跟空白或汉字——

```python
re.match('^\s*(\d{1,2})(?:\s|(?=[\u3400-\u9fff]))', span['text'])
```

但识字表附录页上的课次是**独立的单字符 span**（如该页 x=82、size=18 的 `5`），后面没有任何字符，
正则不匹配 → 该页不产生 `number` 事件 → `state['garden']` 没有被清除 → 紧随其后的
`哥` `弟` `画` `花` 等字继承上一个「语文园地二」，被判成 `sourceType='语文园地'`。

XLSX 里这些字是 `课文` / `汉语拼音5`，于是出现 `sourceType` 差异；该差异在第 216 行被显式判为
「不可自动修」并抛错，导致整个脚本失败。

定位路径：先在 `raise` 前打印两侧取值，得到
`row 49 text=哥 pdfType='语文园地' xlsxType='课文' pdfLesson=None xlsxLesson='汉语拼音5'`；
再导出该页 span 列表，看到 `语文园地二`（y=452）与 `5`（y=492, x=82）之间没有任何重置事件。

**修复**：正则补 `$` 分支，纯数字 span 也认作课次：

```python
re.match('^\s*(\d{1,2})(?:\s|$|(?=[\u3400-\u9fff]))', span['text'])
```

**验证（E1）**：

- `python3 web/tools/proofread-textbooks.py --check` 退出码 0，输出
  `{"books":12,"tables":32,"rows":7819,"changedRows":927,"changedCells":1069,...}`。
- 未改动 `data/resources/textbooks/proofread-corrections.json` 与 12 册公开 JSON：
  修复后生成结果与既有 corrections 一致——**数据本身正确，错的是识别**。
- `npm run textbooks:check` 12 册全部通过。

阶段 B 已把脚本迁到 `web/tools/`，本文旧路径按现状读作 `web/tools/proofread-textbooks.py`。
