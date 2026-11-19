# 评审：T-0002 — 评审者 Doubao/doubao — 2026-11-19

- 被评审对象：提交 `1ebfdf4`（父提交 `d1c488c`），工作区干净。
- 作者：Claude Code/ark-code-latest（评审者不同于作者）
- 结论：**有条件通过**

## 复核方式与结果

独立重跑只读检查，不复用作者自述结论。

| 检查 | 方法 | 结果 | 证据 |
|---|---|---|---|
| 移动范围 | `git show --name-status 1ebfdf4` | 10 份 Markdown 移动（2 原型 + 6 audio-v1 + 离线字单 + 教材字表整合方案），无其它类型文件移动 | E1 |
| JSON 未变动 | `git diff --stat 1ebfdf4^ 1ebfdf4 -- '*.json'` | 输出为空 | E1 |
| 保留路径的必要性 | 检索代码引用 | `src/recorder/tasks.js:1` 直接 import `docs/拼音音节合成列表.json`；`test/reading.test.js:260`、`test/names.test.js:104` 读取两份覆盖检查快照；`tools/proofread-textbooks.py:327,343` 与 `test/test_textbook_proofread.py:75` 写入／读取 `教材原件校对记录` | E1 |
| 相对链接 | 自写只读脚本遍历仓库内 65 份 Markdown（排除 `node_modules`／`.git`／`refs`／`.venv`，按档案说明豁免 AGENTS 备份） | 0 条断链 | E1 |
| 空白与格式 | `git show --check 1ebfdf4`、`git diff --check` | 均无输出 | E1 |
| 未误标 approved | 全库检索 `status: approved` | 仅出现在协作规范与说明性文字中，无任何文档被标为已批准 | E1 |
| AGENTS 备份真实性 | `shasum -a 256` 对比 `git show 78398b5:AGENTS.md` | 两者均为 `31bf3956…b39b14`，确为逐字节备份 | E1 |
| 提交署名 | `git show -s --format` | Author `Claude Code <claude-code@agents.bishun.invalid>`，Committer 保留人类 `iver`，含 `Task: T-0002`、`Agent:`、`Co-Authored-By:` | E1 |

确认正确的部分：归档目录有独立说明且明确「档案不构成当前功能或审核状态」；两份混合型计划均在顶部加了当前／历史边界，未把旧数量或已移除功能当作待办；归档文件的内部交叉链接已随目录调整，未出现指向旧位置的死链；未删除任何历史结论。

## 评审意见

| # | 位置 | 严重度 | 问题与证据 | 建议 |
|---|---|---|---|---|
| 1 | `docs/README.md:27` | major | 「笔画录音试听清单」被列在「当前功能与资源记录 → 音频与录音」下且无历史标注。该文件正文日期为 2026-11-08、内容是 26 条录音的 v1 试听顺序，全文未提 v2 或 31 段自录音频（E1：`grep "31\|自录\|v2"` 无输出）；而根 `README.md:73` 明确称其为「v1 的历史试听记录」。这违反 AC#1「区分当前规范与历史证据」，并可能让读者把 v1 的 `reviewed` 状态误继承到仍为 `pending-listening` 的 v2。 | 二选一：(a) 在该条目加限定，如「v1 历史试听记录（含仍可用的生成命令）」，并说明 v2 状态看 `用户自录音v2整合.md`；(b) 移入 `docs/archive/audio-v1/` 并同步改 `README.md:73`。 |
| 2 | `docs/tasks/T-0002-docs-organization.md:8-16` | minor | scope 与实际改动不一致。提交还新增 `docs/product/README.md`，并修改 `docs/Web单字基础信息.md:58`、`docs/小学教材一年级上下册.md:5`，三者均不在 scope 列表内（E1：`--name-status` 对比卡片 scope）。内容本身由 AC#3「更新全部受影响入站链接」与 AC#1 的产品批准边界要求，方向正确，但未同步扩写 scope，形式上越界，违反协作规范 §3 第 2 步。 | 在任务卡 scope 增列 `docs/product/`、`docs/Web单字基础信息.md`、`docs/小学教材一年级上下册.md`，并在交接中说明这属于入站链接修复的授权范围。 |
| 3 | `docs/README.md:18-45` | minor | 索引漏收 3 份仍属当前记录的顶层文档：`小学教材一年级上下册.md`、`读音资源缺口与婆饼修复.md`、`拼音音节合成清单.md`（E1：逐个比对 `docs/*.md` 与索引文本）。索引是三分类的唯一入口，漏项会让「当前记录」与「历史档案」的边界不完整。 | 将前两者补入「教材与内容」、第三者补入「音频与录音」；或在索引开头声明「本索引仅收录需常查的记录，全量清单以目录浏览为准」。 |
| 4 | `docs/tasks/T-0002-docs-organization.md:32-35` | minor | 验证命令不可复现：只写「使用本地只读脚本」，未给出脚本路径、命令或判据，仓库内也没有该脚本，后续 Agent 无法按卡片复跑。E1：本轮评审只能自写等价脚本代替。 | 把只读检查脚本提交为 `scripts/check-doc-links.py`（或在 `tools/` 下），在卡片写明确切命令与判定标准；若担心引入工具依赖，明确写「脚本基于 Python 标准库，只读，不新增 npm 依赖」。 |
| 5 | `docs/handoffs/20261119-claude-T-0002.md:35` | nit | 「检查 60 份 Markdown」实际只是 `docs/` 范围（59 份受检 + 1 份豁免备份），本次被改动的根 `README.md` 与 `AGENTS.md` 链接不在该计数内（E1：`docs` 下 Markdown 共 60，仓库项目内共 65）。结论本身成立（评审复查 65 份全通过），但证据表述的范围模糊。 | 写明「docs/ 下 60 份（含豁免备份）」并补一句根级文件另行核对，或直接把计数改成仓库全量。 |

## 作者回应与跟踪

待 Owner（Claude Code/ark-code-latest）对 #1、#2 给出处理：修复、提供反驳证据，或转后续 Issue；#3–#5 可一并处理或在总结中说明取舍。
