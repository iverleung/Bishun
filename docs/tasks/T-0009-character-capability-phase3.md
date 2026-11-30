---
id: T-0009
title: 字符能力层阶段 3：打通覆盖层运行时与 partial 播放契约
status: done
owner: "Doubao/doubao"
reviewer: "Claude Code（独立只读评审，非 Doubao）"
depends: [T-0007, T-0008]
scope:
  - src/data/capability-overlays.js
  - src/data/character-store.js
  - src/playback/controller.js
  - src/web/app.js
  - test/character-overlays.test.js
  - test/playback.test.js
  - test/preview.test.js
  - docs/tasks/T-0009-character-capability-phase3.md
  - docs/handoffs/20261201-doubao-T-0009.md
---

## 目标

按 `docs/reviews/20261124-character-capability-plan.md` 第 5、8、9 节与
`tmp/traditional-chinese-optimization-plan.md` 阶段 A，把 T-0008 已落盘的稀疏覆盖层接入运行时，
并让 `partial` 字符按第 5 节的“部分数据契约”播放与展示。

本任务只做阶段 A（能力层阶段 3），不新增数据、不改读音表、不接入原生包检查。

## 范围与不做

- 只改上面 `scope` 列出的运行时文件与测试；`src/web/print.js` 本轮不接入（打印不消费笔画名称，避免无收益请求）。
- 不改 `public/character-capabilities/`、不改 `tools/character-capabilities/`、不改 `package.json`。
- 不动工作区已有的未提交改动（原生音频、图标、splash、双指缩放保护等），不改回滚，不新建提交。
- 日志与错误结构不记录用户查询的字符内容以外的敏感信息；不读写任何 `.env` 或凭证。

## 实现要求

1. `record.strokeNames` 消费断点
   - `CharacterStore.buildRecord()` 对外暴露的 `strokeNames` 必须是最终合并后的 `capability.strokeNames`，
     使 `PlaybackController`、`app.js` 逐笔提示与 `practice.record.strokeNames` 都拿到覆盖层名称。
2. 异步预加载 / 同步快照分离
   - 新增 `src/data/capability-overlays.js`：懒加载并去重缓存 `public/character-capabilities/v1/manifest.json`，
     仅当 `manifest.characters[char]` 存在时按 `manifest.characters[char].file` 经 `resourceUrl()` 请求逐字 JSON，
     按 manifest 的 `strokeCount` / `glyphSha256` 预校验。
   - `CharacterStore` 新增可选异步钩子 `prepareOverlay(char, { signal })`，在 `resolveOverlayRecord()`
     进入两次同步 `getOverlay(char)` 快照与 `checksums.json` 复核前 `await`。
   - 绝不让 Promise 进入 `snapshotStrokeOverlay()`；`AbortError` 与字形 manifest / 字形 JSON / `NAME_COUNT`
     等基础资源错误继续抛出；仅覆盖层自身加载/超时/格式/校验失败时降级，重建无覆盖层记录
     （显式清除 `overlaySignature`、`glyphSha256` 与旧覆盖详情，绝不返回旧 `cached`）。
3. `partial` 播放与正交状态展示
   - `PlaybackController.play()` 在创建 `audioPreparation` 前判断 `if (this.names[index])`，未知笔不调用 `audio.prepare()`。
   - 单次整字播放会话中首次遇到未知笔只设置一次汇总提示；重播、续播、单笔播放、切字、连续组播放时正确清理/重置，
     不覆盖后续已知笔的真实音频错误。
   - `src/web/app.js` 用 `record.capability` 区分完整度（`complete` / `partial` / `unresolved`）与复核状态
     （`provisional` / `verified` / `pending`），不得把 `complete + provisional` 显示成“部分暂缺”。

## 验收标准（可被机器或人客观判断）

- [x] `store.load('學')` 的 `record.strokeNames` 为 16 位覆盖层名称，`capability.strokeAvailability === 'complete'`，
      `strokeDetails` 全部 `provisional`。
- [x] `store.load('學') -> player.query('學') -> play()` 时 `audio.prepare()` 实收 16 个覆盖层笔画名称；`體` 为 23 个。
- [x] `膽` 防回退：17 位名称、索引 5 为 `横撇`，17 位统一 `provisional`。
- [x] 并发同字只请求一次；两字乱序完成；超时后重试可成功；加载中换查询不串字。
- [x] 哈希等待期覆盖层变更/移除后按当前快照重建，不沿用旧名称。
- [x] 覆盖层 404 / 非法 JSON / 哈希不符时返回基础字形记录（`overlaySignature === null`、`glyphSha256 === null`），
      且不保留旧覆盖名称。
- [x] `亟`：6 个已知笔调用 `prepare`、2 个未知笔不调用；摘要提示整字仅一次；覆盖暂停续播、重播、单笔播放、
      关闭声音与连续组播放。
- [x] `complete + provisional` 的逐笔名称正常显示，不出现“部分暂缺/暂缺”。
- [x] 门禁全绿（见下）。

## 独立评审结论（2026-12-01）

- Reviewer：Claude Code（独立只读评审，两轮，session `8ba8391b-c4c4-4c9f-911a-b704de41edce`）
- 结论：**通过（0 Blocker / 0 Major / 0 功能遗留）**；第 1 轮 2 Major / 1 Minor 均已修复并通过第 2 轮复核，宿主复跑 `test/character-overlays.test.js` + `test/playback.test.js` 39/39 通过。

## 验证命令

```bash
npm test
npm run resources:check
npm run capabilities:check
npm run capabilities:overlays:check
npm run capabilities:readings:check
npm run build
npm run docs:check
node --check src/data/capability-overlays.js src/data/character-store.js src/playback/controller.js src/web/app.js
git diff --check
```

## 环境与批准

- 全部为本地/离线命令，无外网计费请求、无生产写操作。
- 用户已在当前会话授权按阶段 A 实施，并要求不提交 Git，交由独立 Reviewer 评审。

## 相关决策 / 文档

- `docs/reviews/20261124-character-capability-plan.md`（第 5、8、9 节）
- `tmp/traditional-chinese-optimization-plan.md`（阶段 A）
- `docs/tasks/T-0008-character-capability-phase2.md`（覆盖层数据来源与状态口径）
- `docs/templates/handoff.md`

## 备注

- 本任务 card 状态推进由独立 Reviewer 决定；Owner 完成实施后写交接，不自行改 `status` 之外的评审字段。
