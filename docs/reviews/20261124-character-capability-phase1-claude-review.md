# T-0007 字符能力层阶段 1：Claude Code 独立评审记录

- 被评审任务：`docs/tasks/T-0007-character-capability-phase1.md`
- 方案：`docs/reviews/20261124-character-capability-plan.md`
- Reviewer：Claude Code（独立只读评审，非 Owner）
- 评审日期：2026-11-24
- 最终结论：**通过（0 Blocker / 0 Major / 0 Minor）**

## 评审方式

使用本机 Claude Code CLI 对工作区做只读审查：

```bash
claude -p --permission-mode plan \
  --tools "Read,Grep,Glob,Bash" \
  --permission-prompts none \
  --no-session-persistence \
  --max-budget-usd 6
```

Claude 未修改源码、测试或文档，未提交、未安装。每轮评审后由 Owner 修复，再重新发起下一轮；共 8 轮。

## 轮次与问题关闭

| 轮次 | 结论 | 发现 | 处理 |
| --- | --- | --- | --- |
| 1 | 不通过 | M1–M7：旧接口行为、稀疏覆盖层、整字审批、读音审批匹配、数据源版本、审批后 schema、读音复核丢失 | 逐项修复；M1 经任务卡“开工前基线”说明确认不属于阶段 1 行为变化后关闭 |
| 2 | 不通过 | M8 逐字 `glyphSha256` 未纳入 schema/diff；M9 读音重复候选先跳过校验、空 `audioReview` 被默认 | `glyphSha256` 校验、diff 与审批路径补齐；重复值先校验后去重，空字段 fail-closed |
| 3 | 不通过 | M8 未关闭：`glyphSha256` 仍可单独审批、`strokeCount` 变化跳过哈希检查、CLI 可接受数组审批 | 移除 `glyphSha256` / `strokeCount` 审批白名单；哈希检查前移；CLI 拒绝数组审批 |
| 4 | 不通过 | M8 门禁范围内关闭；新发现 `CharacterStore` 未传当前字形哈希，过期 accepted 覆盖层仍输出 verified | 运行时懒加载 `checksums.json`，有覆盖层时强制 64 位哈希匹配 |
| 5 | 不通过 | M9-1 缓存命中绕过覆盖层哈希；M9-2 纯契约双方缺哈希仍可 verified | 缓存记录保存覆盖层签名与哈希；契约要求覆盖层非空时必须携带匹配哈希 |
| 6 | 不通过 | R6-1 校验表被永久缓存；R6-2 原型继承与 `toJSON` 绕过；R6-3 覆盖层移除与哈希等待交错仍返回旧 verified | 校验表每次复核重新获取；统一 `snapshotStrokeOverlay()` 自身数据属性视图；`await` 后重新读取覆盖层 |
| 7 | 不通过 | R7-1 `strokeNameMeta` 自定义数组原型或伪造 `map` 可改变校验视图 | 两个数组要求原生原型；按索引读取自身数据属性，不再调用输入数组的 `map` |
| 8 | **通过** | 无 | — |

## 最终复核结论

- R7-1：已关闭。
- R6-1：已关闭，覆盖层复核不再读取缓存校验表。
- R6-2：已关闭，校验与缓存签名基于同一份自身数据属性快照；旧公开字段保持不变。
- R6-3：已关闭，校验表等待后重新读取覆盖层，移除或替换不会交付旧授权。
- M1–M9 既有修复未发现被后续改动破坏。

Claude 额外用只读最小脚本验证了：

- 数组子类、自定义数组原型、数组空洞、顶层字段访问器、meta 字段访问器及继承属性均被拒绝。
- 伪造 `map` / `filter` / `toJSON` 不改变快照内容。
- 无覆盖层普通记录不会请求校验表。
- 校验表等待期间替换覆盖层时返回新覆盖层对应的记录。

## 本轮验证证据

- `node --test test/character-capability.test.js`：24/24 通过。
- `node --test test/resources.test.js test/character-capability.test.js`：45/45 通过。
- `npm test`：165/165 通过。
- `npm run capabilities:check`：9574 字，变更 0，未批准回退 0。
- `npm run resources:check`：9574 字逐字 gzip 校验通过。
- `npm run docs:check`：104 份 Markdown 本地相对链接可解析，`git diff --check` 通过。
- `npm run build`：构建通过。

## 边界

- 本次评审只覆盖阶段 1 的契约、基线、门禁与运行时接入。
- 未提交、未推送、未安装到手机。
- 阶段 2 数据迁移、`public/character-capabilities` 运行时覆盖层、原生包能力检查不在本次评审范围。
