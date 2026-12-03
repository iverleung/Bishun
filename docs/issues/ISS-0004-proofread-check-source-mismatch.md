---
id: ISS-0004
title: proofread-textbooks.py --check 在默认与备份路径下均失败（一年级上册 row 49）
status: open
severity: major
affected:
  - tools/proofread-textbooks.py
  - resources/textbooks/proofread-corrections.json
introduced_in: ""
resolved_in: ""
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

- 未定位。错误发生在 `proofread()` 的表格行比对阶段（`sourceLesson` / `sourceType` 与 XLSX 行不一致），早于 `sourceHashes` 输出与 `--check` 比对，与 `refs/` 物理位置无关。
- 用 `git show HEAD:tools/proofread-textbooks.py` 的原版脚本（置于仓库根下一层，`ROOT` 解析一致）复现同一错误，说明**不是 T-0024 引入的回归**，而是 HEAD 既有的失败。

## 影响 (Impact)

- 该脚本当前无法产出也无法校验校对结果；`sourceHashes` 哈希链的可验证性只剩静态比对。
- 不影响 Web 构建、`npm test`、`resources:check`。

## 后续 (Next)

- 该阶段 `expected` 直接读当前 XLSX、`src` 来自 PDF，**不读 corrections**；应先做两件事：① 比对当前 XLSX/PDF 的 SHA-256 与 corrections 的历史 `sourceHashes`，区分“源文件变化”与“解析回归”；② 最小复现 row 49 的 `sourceType`/`sourceLesson` 与页码范围差异。
- 定根因后再决定修解析逻辑或更新源数据；若改源，才需要重生成 corrections 与 12 册公开 JSON。
