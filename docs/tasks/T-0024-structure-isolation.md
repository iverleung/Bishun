---
id: T-0024
title: 重写前仓库结构隔离（A0/A1/A2/A4/A5）
status: done
owner: "Doubao/doubao"
reviewer: "Claude Code（R1/R2/R3 独立会话）"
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

## Reviewer 签署

- **R3，2026-12-04：暂不签署 `done`，`status` 保持 `in-review`。** 本次已核对 `f7c7b04` 及当前工作区文件；除下述值域断言外，R2 收尾项基本落实。此缺口不阻止进入 M0，但应在 M1 pack 实现前修正，并在本任务关闭前复核。
- **已通过：** `tools/prepare-textbook-pilot.py:18,24-29` 使用严格 `parse_args()`，未知参数会失败；source ID 必须以 `refs` 为顶层路径段，并保留其余相对路径，不再做 basename 扁平化。`.gitignore:68-92` 与方案所述 Pods、`.symlinks`、嵌套 `.cxx`、签名材料和 pack 忽略规则一致；`package.json:13-21` 与 README/结构说明中的可选功能脚本及 `app:sync`“先 build 再 cap sync”口径一致。
- **pack 量化：** `docs/Flutter重写方案.md:69-74,166` 已明确 `v_enc = round(4v)` 的 1/4 源单位定点和 int16；编码步长为 0.25，最大舍入误差为 0.125，Owner 实测最大偏差 0.111111 源单位与此相容。M1 验收③已将“解码值对量化预期记录逐字段相等”和“原始 JSON 对解码值误差 ≤0.125”分开。`tmp/pack-stats.txt:1-10` 的 9,574 字、1,258,516 个 medians 坐标、2 字/4 个值需取整及最大偏差 0.111111 与方案所述一致；这些全库统计按 **E1-Owner** 采用，R3 未独立复算。
- **关闭前缺口：** `docs/Flutter重写方案.md:74` 又要求所有源坐标值域必须在 `[0,1024]`，并把 1024 当作实际上限。该断言不成立：R3 直接读取 `public/characters/2.0.1/薰.json`（E1），其 medians 含 `-17`、`-38`、`-34`，stroke 路径也含 `-42` 等负值。按现文实现会拒绝真实字形，与 M1“9,574 条全部入包”冲突。应改为依据全库实测最小/最大值并预留 int16 安全余量的编码值域，或明确区分 1024 字面 em 网格与允许越界的实际坐标；同时修正“源坐标上限 1024”的绝对表述。`M1 验收④` 的“任何值与 `round(4v)/4` 不等即失败”建议明确主语为“解码坐标值”，避免被误读为原始值也必须等于量化值。
- **非阻塞加固建议：** `refs` 前缀校验若还要承担目录边界保证，应额外拒绝 `..`、绝对路径等逃逸片段；当前 corrections 为受信任的跟踪数据且现有 13 个 ID 均为平铺 `refs/<name>`，故不影响本次关闭判断。
- **遗留事项：** ISS-0004 继续跟踪 row 49 及教材 `--check`/再生成阻断；ISS-0005 待 T-0022/T-0023 的脚本、ADR、实现和测试进入最终提交树后核对关闭；真实 `flutter create app` 后的 ignore 正反例、模板内层 `.gitignore` 与 lockfile/wrapper/pbxproj 复核列入 M0。R3 未运行测试、统计或 Git 写操作，未提交。
- **R4，2026-12-04：认可并签署 `done`。** R3 的值域缺口已闭合：Owner 实测 medians `[-96, 1014]`、编码 `[-384, 4056]`（E1-Owner），并保留 stroke 负坐标事实；`docs/Flutter重写方案.md:74` 改为 `|v_src| ≤ 1200`、`|v_enc| ≤ 4800`，可覆盖已知越界值且远离 int16 边界。`:166` 已明确“解码后的坐标值 vs 量化预期”，不要求原始 JSON 值等于量化值。遗留项仍为 ISS-0004、ISS-0005 和 M0 真实 Flutter 工程 ignore 复测；本次未运行命令或测试，未提交 Git。
