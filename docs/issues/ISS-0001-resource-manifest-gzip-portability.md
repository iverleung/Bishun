---
id: ISS-0001
title: 字符资源清单的 gzipBytes 随 Node/zlib 版本漂移，导致 resources:check 跨环境失败
status: fixed
severity: major
affected:
  - tools/prepare-character-data.mjs
  - public/characters/2.0.1/manifest.json（本地生成、已忽略）
introduced_in: ""
resolved_in: "2be8778"
regression_test: test/resources.test.js
---

## 现象与复现 (Symptoms)

- Node 22.23.2 下 `npm run resources:check`：`gzipBytes=13941121`，与本地清单一致，通过。
- Node 25.5.0 下同一命令失败：`Error: 清单或许可不匹配：manifest.json`；实测 `gzipBytes=14421146`。
- 两次运行的字数（9574）、`rawBytes`（32,244,361）与 `resourceSetSha256` 完全一致，仅逐字 gzip 总字节不同。[E1：Doubao 2026-11-23 与 Claude Code 2026-11-23 两轮实测]

## 根因分析 (Root Cause)

`tools/prepare-character-data.mjs:27` 使用 `gzipSync(bytes).length` 累计 `gzipBytes`，写入清单；`--check` 在 `:52` 对整份清单文本做严格相等比较。zlib 实现随 Node 版本更新，压缩输出字节数会变化，即使输入与内容哈希不变。[E1：同一资源在不同 Node 版本得到不同 `gzipBytes`；E2：脚本源码]

因此该字段是环境相关的参考指标，不能作为资源内容一致性的判据；真正的完整性依据是逐字 SHA-256 与 `resourceSetSha256`。

## 解决方案 (Resolution)

- 清单一致性比较忽略 `gzipBytes`，其余字段（`count`、`characters`、`strokeCounts`、`rawBytes`、`resourceSetSha256` 等）仍严格比较。
- `gzipBytes` 保留为信息字段，不删除，避免破坏潜在清单消费者。
- 逐字文件校验、`checksums.json`、`ARPHICPL.TXT`、`SOURCE.txt` 的严格校验不变。

## 防劣化与验证 (Prevention & Verification)

- 在 `test/resources.test.js` 增加比较器单测：仅 `gzipBytes` 不同应通过；`count`／`resourceSetSha256` 不同应报出字段。
- 复验：当前 Node 22 下 `resources:check` 通过；手工把本地清单 `gzipBytes` 改为 Node 25 的 `14421146` 后仍通过（模拟跨版本漂移）。
- 修复后由 T-0001 复核链重新确认基线。

## 关闭复核

- Reviewer：Claude Code/ark-code-latest，2026-11-23。
- 结论：通过；`resource-manifest.mjs` 仅忽略 `gzipBytes`，内容字段与逐字哈希校验保留；Node 25.5.0 下 `resources:check` 通过。
- 已归档，`resolved_in: 2be8778`。
