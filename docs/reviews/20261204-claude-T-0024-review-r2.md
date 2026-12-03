# 二次独立评审（R2）：T-0024 修复与 ISS-0005

- 评审对象：`0c59a4a`（R1 修复）、`80a3a7f`（README 决策与 ISS-0005），以及当前工作区对应文件。
- 评审者：Claude Code（R1/R2 独立会话，非 Owner）。
- 总体结论：**有条件通过 T-0024 的结构隔离范围，可以进入 M0；R1 的 B1 已在静态代码层面闭合，B2 按用户决策由 ISS-0005 跟踪，不再要求立即回收 README。**
- 关闭 T-0024 前仍须同步 reviewer、提交状态、交接和实际 scope；M0 完成前须对真实 Flutter 工程复测 ignore。ISS-0004、完整教材再生成和 Python 外部 refs 测试仍未闭合，但不应被表述为“教材链已端到端恢复”。M1 前另有一项 pack 定点数/容差定义需要修正。
- 证据口径：**E1**＝本次直接观察当前文件、路径或指定字形内容；**E2**＝源码、Git ignore 路径语义与提交材料静态核验；**E1-Owner**＝交接/任务卡中作者声称、本次未独立复跑的实测；**E4**＝未验证推断。

## 一、R1 阻断项复核

### B1. refs 逻辑 ID、物理读取与 prepare：当前调用链已修复

**结论：R1 指出的生产脚本 blocker 已闭合（E2）；完整运行时等价性仍未独立证明。**

| 核对点 | 当前事实与位置 | 判定 |
| --- | --- | --- |
| workbook 逻辑 ID | `tools/proofread-textbooks.py:17-22` 分离 `WORKBOOK_NAME`、`WORKBOOK = 'refs/<xlsx>'` 与 `REFS_DIR`；`:252` 用 `WORKBOOK` 写 `sourceHashes`。 | 已修复。当前 corrections 的 13 个键确为 xlsx＋12 册 PDF 的 `refs/<basename>`（`resources/textbooks/proofread-corrections.json:6-18`，E1）。 |
| `proofread()` 物理读取 | `tools/proofread-textbooks.py:127,132,134` 的 workbook、PDF 哈希与 PDF 打开均使用 `REFS_DIR`/`WORKBOOK_NAME`；PDF 的 `source.file` 仍是逻辑 `refs/<name>.pdf`。 | 已修复，逻辑 ID 不随外部目录改变。 |
| `build_outputs()` 物理读取 | `:252,270,316` 均使用 `REFS_DIR`；`:268` 直接采用 result 中的逻辑 source ID，不再用 `ROOT / source['file']` 读文件。 | R1 指出的后续三处 `ROOT` 读取已清除。 |
| prepare 调用链 | `tools/prepare-textbook-pilot.py:16-21` 接受 `--refs-dir` 并设置 `proof.REFS_DIR`；`:24-26` 按 corrections 的逻辑键查物理文件；`:28` 的第二次 workbook 读取也已走 `proof.REFS_DIR`；`:94` 用 `proof.WORKBOOK` 取历史 workbook 哈希。 | 当前平铺 ID 下正确；默认无参数时 `proof.REFS_DIR` 仍为 `<repo>/refs`。 |
| 默认与相对路径 | `proofread-textbooks.py:22,340-342`、`prepare-textbook-pilot.py:19-21`：相对 `--refs-dir` 固定相对仓库 `ROOT`，`~` 会展开；fresh process 的无参数路径保持 `<repo>/refs`。 | 行为明确，但帮助文本只写默认目录，未说明相对参数不是相对调用者 cwd。属于文档/测试便利项，非 blocker。 |
| `--check` 写保护 | `proofread-textbooks.py:345-354` 先构建全部输出；check 模式只比较，不写；非 check 才写 `ROOT/<输出文件>`。输出仍写仓库根是正确行为，不是 refs 物理读取漏洞。 | 写保护语义未被本次修改破坏（E2）。尚未实际越过 row 49，故未证明输出逐字节一致。 |
| 备份文件数量 | 当前 `refs/` 有 12 册 PDF、1 份 `小学语文三表获取方案_v3.pdf` 和 xlsx，共 14 个文件（E1 Glob）。`sourceHashes` 只含前者中的 12 册 PDF＋xlsx，共 13 项。 | `docs/仓库结构说明.md:39` 的“13 PDF＋1 xlsx”与备份数量不矛盾；额外方案 PDF 不参与哈希链。 |

**Owner 证据的边界：** `docs/handoffs/20261204-doubao-T-0024.md:15` 只声称“键存在，本地与外部备份两处哈希都与记录一致”。这只能支持来源文件未变和逻辑键存在（E1-Owner），不能证明 `build_outputs()` 已跑通、prepare 已跑通、`--check` 已通过、默认无参数端到端等价，或仓库内 `refs/` 缺失时 Python 测试可用。交接 `:63` 也明确记录脚本在 row 49 失败。

**新发现或仍残留的低风险点：**

1. `prepare-textbook-pilot.py:18` 使用 `parse_known_args()`，未知或拼错的参数会被静默忽略。对会覆盖 resources/public 教材 JSON 的写脚本，建议改为严格 `parse_args()`；若为兼容测试导入而保留，应说明理由并只允许明确的测试参数。**minor，E2。**
2. `:25` 用 `Path(path).name` 将逻辑 ID 扁平化为 basename。当前 13 个键全部平铺且无重名，所以没有现实漏洞；若未来出现 `refs/subdir/...` 或同名文件，可能查错物理文件。建议校验逻辑 ID 必须以 `refs/` 开头，再取 `relative_to('refs')`，不要无条件丢弃目录。**潜在隐患，当前不阻断。**
3. `proofread-textbooks.py:335` 的 `global REFS_DIR` 在单次 CLI 进程中安全；同进程重复调用 `main()` 且第二次不传参数会保留旧目录。只需在测试/复用前重置默认值，不要求为本任务重构 CLI。
4. `test/test_textbook_proofread.py:18-20` 仍直接调用默认 refs 的 `proofread()/build_outputs()`；`:86,131` 还直接读 `ROOT/proof.WORKBOOK`。因此“删除本地 refs、只用外部备份跑全部 Python 测试”目前不成立。本地 refs 仍在时不影响默认测试；若要瘦身并移走 refs，需先让测试也能接收/注入 refs 根目录。**minor，E2。**

### B2. README 超前提交：接受用户决策，附关闭条件

**结论：处置可接受，不再列为立即修复项。** `docs/issues/ISS-0005-readme-ahead-of-dependencies.md:36-40` 已记录“保留现状、不回收、不改写历史”，并把关闭条件系于 T-0022/T-0023 正式提交。

为避免“磁盘上文件已出现”被误当成 issue 已消解，关闭 ISS-0005 时应同时满足：

1. 在**最终提交树或干净 worktree** 中核对 `app:build:readings`、`app:audio:check:readings`、`app:build:saved`、`app:build:full` 四条脚本确实存在且名称一致。当前 `package.json:14-18` 的对应内容属于他人未提交工作区改动，不能作为 `0c59a4a`/`80a3a7f` 已修复历史快照的证据。
2. ADR-0003、ADR-0004 及 README 实际链接均已入库；实现和测试随 T-0022/T-0023 提交，而不是仍作为未跟踪文件让工作区 `docs:check` 假通过。
3. 在提交树/干净 worktree 跑链接检查；若只在当前工作区跑，必须明确它可能依赖未跟踪 ADR。
4. 将 ISS-0005 链接进 T-0022/T-0023 的关闭验收。当前两份任务卡均未出现 `ISS-0005`（E2），容易在各自评审后遗漏。

不要求回收 README，也不要求修复或重写 `efdff51` 的历史快照；若以后新增“每个 commit 独立可检出”的要求，再另行授权处理。

## 二、`.gitignore`：R1 缺口已覆盖，真实模板仍需 M0 实测

**结论：根规则在路径语义上命中目标，且没有忽略四个指定应跟踪文件（E2）。**

- `app/android/**/.gradle/`、`**/.cxx/`、`**/build/`、`**/local.properties`、`**/key.properties`、`**/*.jks`、`**/*.keystore`（`.gitignore:74-81`）覆盖零层及多层 Android 模块目录，包括 `app/android/app/.cxx/` 和 module 下签名材料。
- `app/ios/Pods/`、`app/ios/.symlinks/`（`:83-84`）、`app/ios/Flutter/ephemeral/`、`Generated.xcconfig`、`flutter_export_environment.sh`（`:85-87`）均已覆盖。
- `app/assets/pack/`（`:92`）只忽略规划中的 pack 产物。
- 当前没有规则忽略 `app/pubspec.lock`、`app/ios/Podfile.lock`、`app/android/gradle/wrapper/gradle-wrapper.jar` 或 `app/ios/Runner.xcodeproj/project.pbxproj`；也没有全局 `*.jar`、`*.lock` 或 pbxproj 忽略。因此这四个目标不会被上述根规则误伤。

**尚未独立证明的部分：** Owner 的正例 6 条、反例 4 条为 E1-Owner（交接 `:16`），R2 未重新执行 `git check-ignore`。当前 `app/` 尚不存在（E1 Glob 无文件），所以这些仍是合成路径探针，不是 Flutter 生成后的真实工程验证。

M0 完成前应在 `flutter create app` 后再次检查实际路径，尤其检查模板可能生成的 `app/android/.gitignore` 等内层规则是否额外忽略 wrapper jar；并确认 Pods、`.symlinks`、`.cxx`、嵌套 JKS、Generated.xcconfig 命中，四类 lockfile/jar/pbxproj 仍可跟踪。`app/ios/DerivedData/` 仍未加入根 `.gitignore`，而 `docs/仓库结构评估.md:86` 将其列入 A0；二选一处理：补规则，或明确“DerivedData 一律显式写到 `tmp/`，不要求默认忽略”，并修正 A0 的完成口径。

另外，`docs/Flutter重写方案.md:121` 仍写这些路径“当前均未覆盖、`git check-ignore` 无命中”，与 `.gitignore:68-92` 和 `:161` 的完成描述冲突。应改为“T-0024 已补根规则，`flutter create` 后必须复测”。**minor 文档过时，不阻止进入 M0。**

## 三、结构、命令、方案数字与 A3

### 3.1 cap 与 native 命令

- `README.md:9`、`AGENTS.md:16` 已改为真实存在的 `app:sync`、`app:ios`、`app:android` 和 `npx cap ...`；`package.json:19-21` 与之相符（E2）。`README.md:11` 的 `dist-app` 与既有 `capacitor.config.json` 一致。
- `docs/仓库结构说明.md:47` 的“等价于 `npx cap sync`”仍不够准确：`npm run app:sync` 会先执行 `app:build`（`package.json:19`），不是裸 `cap sync` 的别名；`app:ios`/`app:android` 才分别等价于 `cap open ios/android`。建议改成“封装命令；sync 前先构建并准备音频”。**minor。**
- `README.md:15` 已写按实际 Xcode 工程选择 `-project`／`-workspace`，`AGENTS.md:18` 仍只写 `-project`，建议同步。`AGENTS.md:19` 的“同一 App ID 会覆盖安装”应补“签名/Team 兼容”前提；签名不一致时不能直接更新，卸载又可能清除沙盒数据。两项均为 R1 已指出的 minor，仍未完全闭合。

### 3.2 A3、public 数量与备份

- A3 撤销论证仍成立：`docs/仓库结构说明.md:25-33`、`docs/仓库结构评估.md:93-99` 保留了“干净克隆 prebuild 缺文件”和“`git rm --cached` 不清历史 blob”两项核心理由。R2 未发现需要重启 A3 的新证据。
- docs 的 161/172 已明确为 `f9fff79` 时点（评估 `:30,52`）；字形目录已改为 9,574＋4 个非字形文件（`:38`，方案 `:40`）；教材 22 个 JSON、index 引用 12 个当前版本的口径仍一致（评估 `:40`，方案 `:83`）。音频 1,711 MP3 与 manifest 170 条/另有 3 个未收录文件的差异仍标为 E4（评估 `:39`），没有被掩盖。
- `pinyin-record` 已改成“未入 Git；已做仓库外全量备份”（结构说明 `:18`），R1 的语义矛盾已消除。3,005/3,005 备份校验仍只有 Owner 证据（`:41`、评估 `:191`），本次未独立核验外部备份。

### 3.3 教材再生成仍有两处表述需要收紧

1. `docs/仓库结构说明.md:19` 已正确说明 public 教材不能仅凭 resources 重建，并标明 ISS-0004 阻断。
2. 但同文件 `:14` 仍把 `resources/textbooks/pilot-v1/` 的“能否重新生成”写成绝对的“不能（依赖原件校对）”。实际上 `prepare-textbook-pilot.py:96-112` 会重写该目录的 12 册 JSON 与 index；它更准确的性质是“被 Web/测试引用、纳入 Git 的受控生成产物”，可由原始 XLSX/PDF＋corrections＋脚本重建，当前同样受 ISS-0004 阻断。手工裁定不可再生不等于生成的 resources JSON 不可再生。
3. `docs/仓库结构说明.md:23` 称 `app/assets/pack/` 可由 `tools/app-pack/build-pack.mjs` 重新生成；当前该脚本不存在（E1 Glob 无结果），`app/` 也尚未创建。应写成“M1 后由计划中的脚本生成”，避免把规划能力写成现成命令。

### 3.4 周数、D5、D4、风险 5/7 与阶段 B

- **周数已一致：** `docs/Flutter重写方案.md:156-158` 为 7–8 周、含 M0 0.5 周；M0–M5 下限/上限加总也是 7/8 周（E2）。
- **D5 条目已补，但产品工作未完成：** `:206` 明确要求 Flutter 编码前新增或更新 approved 产品文档，说明 Flutter 发布载体及 Capacitor 迁移期旧版本定位。这修正了“引用不存在的 D5”，但不表示 approved 文档已经对齐；该前置仍应排在 M1 实现前。
- **D4/M5 已基本对齐：** `:182` 明确审核期也部署公开 Web，association 文件由该域名托管；临时撤站只是改用自定义 scheme 的条件分支，不再是另一套默认方案。
- **风险 5 已部分修复：** `:192` 改为按 D3 迁移，并提到导出桥发版、版本号递增和真机验证须进 M4/M5。但 M4/M5 的产出与验收（`:176-182`）仍未实际列出旧壳 1.0.1、版本号递增、覆盖安装/回滚和数据保留测试。D3 `:204,222,227` 又把旧壳导出桥称为硬前置，因此不能只保留风险段一句话；应在 M4 或独立旧壳发布任务中落实。
- **风险 7 已修复：** `:194` 不再把“过审”等同自动搬迁，而要求迁移/回滚窗口与 Web 维护结论双条件，和 `:237` 一致。不过 `docs/仓库结构评估.md:168-172` 仍把 A5 和阶段 B 条件列为“需要你拍板”，而 A5 已在 `:185` 标完成、方案 `:236` 也按已决策描述。至少应把 A5 移到“已决策”；阶段 B 若尚未获用户最终确认，应明确写成“建议触发条件，待确认”，避免同一事项既是待拍板又是既定事实。

## 四、pack 量化：数字计数待全量复核，“精确无损”和断言公式有实质歧义

**结论：R1 的错误样本 `鱻` 已移除，32/30/4 的来源口径比之前清楚；但当前文字仍不能作为 M1 的机器验收规范。**

1. **“30 个 `.25/.5/.75` 坐标在 1024 网格下精确无损”与抽查不符（E1）。** `public/characters/2.0.1/薰.json` 的 medians 含 `648.25`；`犁.json` 含 `512.75`、`781.25`。若编码是把这些约 `0–1024` 的源坐标直接取整为 int16，它们必然丢失小数，不可能精确无损。除非另设每源单位 ×4 等定点缩放，但 `docs/Flutter重写方案.md:58-71` 没有定义该 scale。
2. `斃.json` 含 `367.22222222222223`、`326.44444444444446`，`瀉.json` 含 `509.8888888888889`、`328.33333333333337`，与“两个字、四个 1/9 类尾数值”的示例一致（E1）。本次没有全库扫描，因此 **32 字、30 字及最大偏差 `<0.001` 的全库结论仍为 E1-Owner**，不能由四个样本外推证明。
3. `:74` 的 `|scaled − round(scaled)| ≤ 0.5` 若表示“对待取整的 `scaled` 做最近整数取整”，该式几乎恒成立，不能识别超差；若 `scaled` 是别的缩放值，则必须定义。它不是有效的异常坐标守卫。
4. `:166` 的“≤1/1024 字符单位”和“任何超过 1 个 1024 网格单位的偏差即失败”只有在明确“源坐标单位/1024 归一化字符单位”后才是同一阈值。还需说明全量往返比较的是**原始 JSON 与解码值**，还是**量化后的预期记录与解码值**；后者才能验证编解码无损，前者必须允许已定义的量化误差。

M1 前建议写成可执行口径：固定 scale 与整数范围；定义量化前后坐标误差及归一化分母；保存 9,574 字扫描报告（字数、值数、最大误差、被取整清单）；编解码逐字段等价与原始到量化值的容差分别断言。若选择 ×4 或更高 scale，应同步修订格式体积、int16 范围和“精确无损”的表述。此项不阻止 M0，但会直接影响 M1 数据正确性。**major（M1 前必须解决）。**

## 五、T-0024 验收、交接与 ISS-0004

### 5.1 任务卡和交接尚未与两个提交后的事实同步

- `docs/tasks/T-0024-structure-isolation.md:4-6` 仍为 `in-review`、`reviewer: "待独立会话复核"`。R1/R2 可作为评审证据，但按项目规则应由非 Owner 的实际 Reviewer 在关闭前亲自填写，不能由 Owner 代填。
- 同文件 `:25` 仍保留“不提交 Git”，`:49` 仍只列 `efdff51`、`3a0ef0b` 并称 R1 修复“另起提交”。实际已有 `0c59a4a` 和 `80a3a7f`（提交材料 3/4，E1）。应更新最终提交哈希或明确“历史要求，后续已另行授权提交”。
- `docs/handoffs/20261204-doubao-T-0024.md:22-25` 仍称最后提交为 `3a0ef0b`、R1 修复未提交；`:28-32` 仍建议“独立会话复核本任务 diff”，没有反映 R1/R2 已完成。修改清单 `:41-54` 漏列 `tools/prepare-textbook-pilot.py`、ISS-0005、R1 报告及实际提交中的 Flutter 方案/ISS-0004 等路径。关闭前应以实际提交和剩余工作区状态重写“当前状态/下一步/文件清单”。
- T-0024 的 `scope`（`:8-20`）也未覆盖实际提交中的 `docs/Flutter重写方案.md`、ISS-0004、R1 评审报告等；应补齐任务实际范围，或说明这些是关联文档而非本任务 scope。
- 验收 `:41` 目前只证明窄口径的“键存在＋哈希一致”，可保留，但建议补上“R2 静态确认全部生产读取路径；端到端和 `--check` 待 ISS-0004”。`:45` 仍写“任何路径下都失败”，与 ISS-0004 已修正的“默认与备份路径下均失败”不一致，应同步为“当前已测的默认及备份输入均在 row 49 失败”，并保持未勾选或明确作为已知外部缺陷跟踪，而不是 T-0024 自身回归失败。

### 5.2 ISS-0004：归因方向已改对，但证据和状态还需更新

- `docs/issues/ISS-0004-proofread-check-source-mismatch.md:31-44` 已正确指出 row 49 位于 XLSX/PDF 行比较阶段，该阶段不读 corrections；下一步应比较历史 sourceHashes 并定位 `sourceType/sourceLesson`。R1 的方向性问题已修复。
- 标题 `:3` 已限定为“默认与备份路径下”，比“任何路径”准确。
- 复现 trace `:26` 仍写 `line 215`，当前抛出点是 `tools/proofread-textbooks.py:217`；应注明这是 R1 前行号或更新 trace。
- 交接已声称本地/备份哈希与 corrections 一致，但 ISS `:43` 仍把“先做①哈希比对”列为待办。应把比对时间、对象、结果和证据写回 issue，再集中做 row 49 字段级最小复现。
- “HEAD 原版同样失败”仍为 E1-Owner：`:34` 没有保留完整命令、临时脚本位置和 trace。R2 从静态 diff 未见本次修改 `:197-217` 的比较逻辑，因此“并非本次 refs 修改引入”总体可信，但完整对照实验仍不可由第三方按记录重建。
- 在 row 49 修复前，不得声称 `proofread-textbooks.py --check`、prepare 或 12 册教材再生成已恢复。该问题不影响当前 Web 构建的结论可保留，但不能据此宣称 Python 教材测试通过。

## 六、剩余问题的建议优先级

| 时点 | 必须/建议处理 |
| --- | --- |
| **进入 M0 前** | 无需再因 B1/B2 阻止启动；保留 ISS-0004、ISS-0005 为显式已知问题。不要把他人未提交的 T-0022/T-0023 文件误当作 T-0024 已提交内容。 |
| **M0 完成 / T-0024 关闭前** | Owner 填写 reviewer 和最终状态；同步两个提交后的交接、scope、文件清单和下一步；对真实 `flutter create` 工程复测 ignore 正反例并检查内层 `.gitignore`；更新方案 `:121`、DerivedData 口径及 A5 待拍板残留。 |
| **T-0022/T-0023 评审与关闭时** | 将 ISS-0005 纳入两卡验收；在最终提交树核对四条 npm 脚本、ADR、实现、测试和文档链接后关闭 ISS-0005，不重写历史。两卡自身的独立评审、真机回归仍按原任务卡执行。 |
| **ISS-0004 修复 / 教材再生成或移走本地 refs 前** | 更新哈希比对结果和 row 49 trace；定位并修复解析或源数据问题；补跑默认 refs、外部 refs、旧无参数调用、`--check` 不写文件及 prepare 全链回归。让 Python 测试支持外部 refs；将 prepare 的未知参数改为显式失败，并评估 basename 扁平化约束。 |
| **M1 开工/验收前** | 完成 D5 的 approved 产品文档；修正 pack 的 scale、精确无损、容差和恒真断言，保存全量量化报告；把结构说明中的 pack 脚本标为计划产物。 |
| **M4/M5 及阶段 B 前** | 将旧壳 1.0.1 导出桥、版本号递增、同签名覆盖安装、数据保留、重复导入和回滚测试列入具体里程碑；阶段 B 按“迁移/回滚窗口＋Web 维护结论”双条件，先迁移并复测密钥 ignore 规则。 |

## 七、验证边界

本次直接读取了提交材料 3/4、相关源码、任务/交接/ISS、方案与结构文档、`.gitignore`、package 脚本及四个字形 JSON；未运行 `git diff`、完整测试、Python 校对、`check-ignore`、docs 链接检查或外部备份校验。因此 Owner 的运行结果均保留为 E1-Owner；本报告只把直接观察到的文件内容、路径和字形值标为 E1，把代码路径与 ignore 规则推断标为 E2。工作区中 T-0022/T-0023 的未提交实现、脚本和 ADR 不属于本次独立验证范围。
