---
id: T-0018
title: 繁体优先队列第六批 76 字笔画覆盖层与读音
status: done
owner: "Claude Code"
reviewer: "Antigravity（独立评审，非 Claude Code）"
depends: [T-0010, T-0011, T-0012, T-0014, T-0015, T-0016, T-0017]
scope:
  - docs/tasks/T-0018-trad-batch6-overlays-and-readings.md
  - tools/character-capabilities/generate-trad-batch6-overlays.mjs
  - public/character-capabilities/v1/manifest.json
  - public/character-capabilities/v1/characters/
  - src/web/character-readings-fallback.json
  - docs/reviews/20261201-trad-batch6-source-check.md
  - docs/验收记录/character-capabilities-baseline-20261124.json.gz
  - docs/验收记录/character-capabilities-baseline-20261124-summary.json
  - docs/验收记录/trad-stroke-review-queue.json
  - test/character-overlays.test.js
  - test/character-readings.test.js
  - test/trad-queue.test.js
  - test/character-package.test.js
  - docs/handoffs/20261201-claude-T-0018-trad-batch6.md
---

## 目标

为繁体优先队列第六批全部剩余可匹配 `cnchar-trad@3.2.6` 笔数的 76 字（`島 戶 評 寶 釋 顧 貨 歐 聞 壞 討 麗 監 臨 艦 雜 灣 減 測 敗 劍 漸 貴 槍 樓 縣 畫 遺 謝 魯 慮 銷 鐘 詩 趕 劇 損 錄 鄉 歸 飯 額 順 輸 搖 脫 補 謂 療 澤 滅 鮮 詞 聖 擇 尋 廠 奧 載 宮 陰 園 謀 孫 頂 鎮 練 爺 館 礎 寧 紙 諸 訓 絲 戲`）补齐稀疏笔画名称覆盖层；对其中读音仍为 `unresolved` 的字补齐普通话／国语多音候选。名称与读音全部维持 `provisional`，不宣称教学审核。

## 范围与不做

- 以 `cnchar-trad@3.2.6` 为逐位候选，以 `public/characters/2.0.1/<char>.json` 的 `strokes.length` 和逐笔 `medians` 为当前字形对齐依据；含 `|` 逐位裁定，非歧义候选与字形不一致必须进入显式白名单并在来源核验文档记录。
- `点2` 等数字后缀按既有规则归一化并保留 raw；最终名称必须同时可在 v1/v2 笔画音频目录解析。
- manifest 和读音目录升至 `1.7.0`；保留既有 203 字及 `glyph.resourceSetSha256`，逐字绑定 `glyphSha256`、`strokeCount` 与数据集，总计 279 字。
- 读音按 `moe-2021` 或标准普通话／国语候选补充，不删减已有候选。
- 重生成基线、summary 与队列；新增 76 字覆盖层、真实运行时消费、读音和出队回归，更新包文件数；队列只保留 24 个笔数不匹配字。
- 不修改 `public/characters/`；不修改、暂存或回滚任务开始前已有未提交内容。
- 本轮 `--no-git-commit`，不创建提交。
- 工作区已有另一份 `T-0018` 拼音录音任务及同名交接，本任务保留它们，并使用独立任务文件名与 `20261201-claude-T-0018-trad-batch6.md` 交接文件名。

## 验收标准

- [x] manifest 为 `1.7.0`，总计 279 字；本批 76 字全部 `complete`，名称及 meta 等长、非空且全部 `provisional`。
- [x] 来源核验文档记录每字来源、逐笔最终名称、全部 `|` 歧义裁定和无 `|` 候选与 `medians` 的显式差异。
- [x] 本批原 `unresolved` 读音均补齐，保留多音候选和 `provisional` 状态；读音目录为 `1.7.0`，schemaVersion 保持 1。
- [x] 基线门禁为 0 变更 / 0 回退 / 0 已批准；76 字均从队列移除，队列仅剩 24 个笔数不匹配字。
- [x] 用户声明的能力层、打包、音频、资源、测试、构建、文档、语法与 whitespace 检查全部实际运行并记录真实结果。

验证记录见 `docs/handoffs/20261201-claude-T-0018-trad-batch6.md`。其中包检查的 `dist-app` 通过，但既有 iOS／Android 目录仍为 v1.6.0，当前任务无原生目录写权限，故该命令退出 1；未越权同步。

## 独立评审结论（2026-12-01）

- Reviewer：Antigravity（独立评审，非 Claude Code）
- 结论：**通过（0 Blocker / 0 Major / 0 Minor）**
- 核验：宿主实测 `check-baseline.mjs`（0 变更 / 0 回退）、`check-overlays.mjs`（v1.7.0 279 字 complete）、`check-readings.mjs`（v1.7.0 900 条）、`dist-app` 280 文件一致及 58/58 专项单测全绿（`E1`）。
