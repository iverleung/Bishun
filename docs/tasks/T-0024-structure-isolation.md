---
id: T-0024
title: 重写前仓库结构隔离（A0/A1/A2/A4/A5）
status: in-review
owner: "Doubao/doubao"
reviewer: "Claude Code（R1/R2 独立会话，见 docs/reviews/20261204-claude-T-0024-review.md 与 -r2.md）"
depends: []
scope:
  - .gitignore
  - README.md
  - AGENTS.md
  - tools/proofread-textbooks.py
  - tools/prepare-textbook-pilot.py
  - docs/仓库结构评估.md
  - docs/仓库结构说明.md
  - docs/README.md
  - docs/reviews/20261204-claude-structure-review.md
  - docs/tasks/T-0024-structure-isolation.md
  - docs/handoffs/20261204-doubao-T-0024.md
  - docs/issues/ISS-0005-readme-ahead-of-dependencies.md
  - docs/issues/ISS-0004-proofread-check-source-mismatch.md
  - docs/Flutter重写方案.md
  - docs/reviews/20261204-claude-T-0024-review.md
  - docs/reviews/20261204-claude-T-0024-review-r2.md
---

## 目标

按 `docs/仓库结构评估.md` v0.2（已并入 Claude 结构评审）执行阶段 A 的隔离动作，为 Flutter 重写腾出干净边界。**不做目录搬家。**

## 范围与不做

- A0：`.gitignore` 增加 `app/` 的 Flutter 生成态、构建输出与本地签名材料；不忽略 `pubspec.lock`。
- A1：清空 `tmp/`（用户明确确认其中文件都不需要保留），保留 `tmp/` 目录本身。
- A2：`README.md` 与 `AGENTS.md` 写明原生工程归属：根 `ios/`、`android/` 属旧 Capacitor 壳；Flutter 固定在 `app/`。
- A4：新增 `docs/仓库结构说明.md` 说明“源 / 构建生成”归属，并接入 `docs/README.md` 索引。
- A5：`refs/` 原件备份到仓库外，`tools/proofread-textbooks.py` 增加 `--refs-dir`，`sourceHashes` 逻辑 ID 保持 `refs/<书名>.pdf` 不变。
- **撤销原 A3**（停跟踪 `public/audio`、`public/textbooks`、`public/character-capabilities`）：评审证明会让干净克隆 `prebuild` 失败，且不减少克隆体积。

## 验收标准

- [x] `git check-ignore` 对 `app/` 生成态、`local.properties`、`Generated.xcconfig`、`app/assets/pack/`、`app/ios/Pods/`、`app/ios/.symlinks/`、`app/android/app/.cxx/`、`app/android/app/release.jks` 均命中；`pubspec.lock`、`Podfile.lock`、`gradle-wrapper.jar`、`project.pbxproj` 不命中。
- [x] `tmp/` 清空，`du -sh tmp` 归零。
- [x] `refs/` 备份 14 个文件全部 SHA-256 校验通过；`pinyin-record/` 备份 3,005 个文件全部校验通过。
- [x] `proofread-textbooks.py` 与 `prepare-textbook-pilot.py` 都支持 `--refs-dir`；`WORKBOOK` 逻辑 ID 恢复为 `refs/<xlsx>`，实测该键存在于 corrections 且本地/备份两处哈希都与记录一致（见交接 R1）。
- [x] `npm run docs:check` 通过。
- [x] 独立评审 R1：`docs/reviews/20261204-claude-T-0024-review.md`（B1 已修）。
- [x] 二次评审 R2：`docs/reviews/20261204-claude-T-0024-review-r2.md`（有条件通过：B1 静态闭合，可进 M0；pack 量化与文档同步项按 R2 优先级处理）。
- [x] R1 的 B2（README 先于依赖提交）已决策为“保留现状、待 T-0022/T-0023 提交时消解”，记录为 `ISS-0005`。
- [x] `proofread-textbooks.py --check` 在当前已测的默认与备份输入下均于 row 49 失败（HEAD 原版同样失败）；按 ISS-0004 跟踪，不属本任务回归。

## 备注

- 已提交 `efdff51`（结构）、`3a0ef0b`（方案）、`0c59a4a`（R1 修复）、`80a3a7f`（B2 决策）；`public/` 源/产物分离推迟到阶段 B，前置是干净环境可生成或不可变备份方案。
- `refs/` 物理目录仍留在工作区（只做外部备份 + 参数化），避免打断 `sourceHashes` 哈希链。
