---
id: T-0013
title: 界面繁体中文与语言偏好
status: done
owner: "Claude Code"
reviewer: "Antigravity（独立评审，非 Claude Code）"
depends: []
scope:
  - docs/tasks/T-0013-traditional-chinese-ui.md
  - src/web/i18n.js
  - src/web/preferences.js
  - src/web/app.js
  - src/web/saved-library.js
  - src/web/textbook-picker.js
  - src/web/share.js
  - src/web/print.js
  - index.html
  - print/index.html
  - test/i18n.test.js
  - test/preview.test.js
  - package.json
  - docs/handoffs/20261201-claude-T-0013.md
---

## 目标

为新版主界面与打印页增加 `zh-Hant` 界面文案；默认跟随浏览器／系统语言，并允许在设置中选择“跟随系统／简体中文／繁體中文”。选择立即生效并持久化，恢复默认设置回到 `auto`。

## 范围与不做

- 偏好新增 `locale: 'auto'`，仅接受 `auto`、`zh-Hans`、`zh-Hant`；沿用既有 localStorage 键并兼容旧数据。
- 新增语言检测、界面翻译与受控静态 DOM 应用模块；静态文本、占位符、标题和无障碍标签使用显式简体源键。
- 主页面、生字本、教材选择器、分享及打印页的动态界面文案按当前语言重绘；打印页读取同一偏好。
- **只翻译界面文案。** 不转换查询输入、当前字组、历史、生字本汉字或名称、分享汉字、教材汉字／词语／课题、拼音、字形及 `strokeNames`；教材与错误中的用户内容保持原样。
- 保留工作区既有品牌、原生音频、图标、splash、手势等未提交改动；不做无关重构、不新增依赖。
- 本任务 `--no-git-commit`，不暂存、不提交、不回滚。

## 验收标准

- [x] 系统 `zh-TW`／`zh-HK`／`zh-MO`／`zh-Hant` 解析为 `zh-Hant`，`zh-CN` 与非中文解析为 `zh-Hans`；`navigator.languages` 优先，显式偏好优先于系统。
- [x] `locale` 校验、持久化、非法回退和重置均有回归；旧偏好测试结果按新增字段适配。
- [x] 设置菜单可键盘操作，切换后立即更新 `lang`、静态与动态界面；重置恢复 `auto`。
- [x] 主页面和打印页全部声明的 `data-i18n` 键及动态界面消息在繁体模式有完整、地道的翻译。
- [x] 自动化边界检查证明用户汉字、清单内容、教材内容、拼音和笔画名称不经过界面转换。
- [x] `npm test`、`npm run build`、`npm run docs:check`、改动 JS 的 `node --check` 与 `git diff --check` 实际运行并记录。
- [x] 写入交接；独立 Reviewer 已完成评审并关闭。

## 独立评审结论（2026-12-01）

- Reviewer：Antigravity（独立评审，非 Claude Code）
- 结论：**通过（0 Blocker / 0 Major / 0 Minor）**
- 核验：宿主实测 7 个 Web JS 文件 `node --check` 通过，`test/i18n.test.js` + `test/preview.test.js` 共 **36/36 通过**（`E1`）；`locale: 'auto'` 校验/重置、`data-i18n` 全覆盖及用户汉字/笔画名称不误转边界均已验证。真实浏览器桌面/移动视口与系统语言跟随目测待后续统一验收。
