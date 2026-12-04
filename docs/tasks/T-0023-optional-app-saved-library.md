---
id: T-0023
title: App 生字本改为编译期可选并默认不激活
status: in-review
owner: "Doubao/doubao"
reviewer: "待独立会话复核"
depends:
  - T-0022
scope:
  - tools/build.mjs
  - vite.config.js
  - src/web/app.js
  - package.json
  - README.md
  - docs/product/capacitor-app.md
  - docs/adr/ADR-0004-optional-app-saved-library.md
  - docs/tasks/T-0023-optional-app-saved-library.md
  - docs/handoffs/20261203-doubao-T-0023.md
---

## 目标

用户要求把“生词本／生字本”也做成 App 编译期可选功能，默认不激活。Web 行为保持不变，需要时用显式开关构建。

## 范围与不做

- 新增编译期开关 `VITE_APP_SAVED_LIBRARY`（`0`／`1`）：Web 默认 `1`，App（`--app`）默认 `0`。
- 关闭时：不实例化 `SavedQueries` 与 `createSavedLibrary`，不绑定收藏相关事件，隐藏“我的生字本”折叠区与“收藏”按钮；Rollup 将生字本模块从 App 主包裁掉。
- 保留既有本机生字本数据，不读取、不展示、不删除；重新开启构建后可继续使用。
- 开启时与 Web 现状一致：最多 30 条、每条 20 字、导入导出与旧数据兼容。
- 不修改 `src/web/saved-library.js` 与 `src/web/saved-queries.js` 的业务逻辑，不涉及读音开关的既有实现，不提交 Git。

## 验收标准

- [x] 默认 `npm run app:build` 后 App 主包不含 `bishun-saved-queries`／`生字清单` 等生字本代码，主包由 92.13 KB 降至 82.97 KB。
- [x] `VITE_APP_SAVED_LIBRARY=0` 时启动即隐藏“我的生字本”和“收藏”，无触发入口。
- [x] Web 构建（默认 `1`）仍包含生字本代码，行为不变。
- [x] `npm test` 253 项全量通过；`npm run docs:check` 通过。
- [ ] 独立会话复核 diff 与构建证据（待办）。
- [ ] 真机回归：默认 App 内确认入口隐藏、收藏不可达（待装机）。

## 备注

- 关闭版本只是不显示、不加载、不写入；不做数据迁移或清除。
- 静态弹窗 markup 仍留在 HTML 中但不可达，未进一步裁剪，避免改动共享模板。
