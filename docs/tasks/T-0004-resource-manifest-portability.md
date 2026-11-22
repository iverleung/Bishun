---
id: T-0004
title: 修复字符资源清单的跨 Node/zlib 版本校验
status: claimed
owner: "Doubao/doubao"
reviewer: ""
depends: []
scope:
  - tools/prepare-character-data.mjs
  - tools/resource-manifest.mjs
  - test/resources.test.js
  - docs/issues/ISS-0001-resource-manifest-gzip-portability.md
  - docs/tasks/T-0004-resource-manifest-portability.md
  - docs/handoffs/
  - docs/reviews/
---

## 目标

让 `npm run resources:check` 只对资源内容相关字段做严格比较，不再因 Node/zlib 版本不同导致的 `gzipBytes` 漂移而失败，同时保留逐字哈希与资源集哈希校验。

## 验收标准（可被机器或人客观判断）

- [ ] `gzipBytes` 不参与清单一致性判定；其他字段仍严格比较。
- [ ] 新增单测覆盖“仅 gzipBytes 不同通过”和“内容字段不同失败”。
- [ ] 当前 Node 下 `npm run resources:check` 通过；把本地清单 `gzipBytes` 改为另一版本实测值后仍通过。
- [ ] `npm test`、`npm run build`、`docs:check` 无回归。
- [ ] 交接记录命令、结果、未提交文件与遗留进程。

## 验证命令

```bash
npm run resources:check
npm test
npm run build
npm run docs:check
git diff --check
```

## 环境与批准

仅本地工具与测试；资源目录为忽略的生成产物，不读取秘密文件，不下载数据。

## 相关决策 / 文档

- [ISS-0001](../issues/ISS-0001-resource-manifest-gzip-portability.md)
- [T-0001 基线验证](T-0001-setup-and-verify.md)
