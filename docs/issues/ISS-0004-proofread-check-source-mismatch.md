---
id: ISS-0004
title: proofread-textbooks.py --check 任何路径下都失败（一年级上册 row 49）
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
File "tools/proofread-textbooks.py", line 215, in proofread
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

- 需先确认 XLSX「汇总与质检」行 49 与 `resources/textbooks/proofread-corrections.json` 的期望是否已漂移（可能是 XLSX 被重存或教材源书版本变化）。
- 定根因后再决定是修脚本比对逻辑，还是重生成 corrections（后者会连带 12 册哈希与公开 JSON）。
