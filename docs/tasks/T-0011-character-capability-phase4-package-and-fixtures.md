---
id: T-0011
title: 字符能力层阶段 4：版本化共享夹具与多端覆盖层包校验
status: done
owner: "Claude Code"
reviewer: "Antigravity（独立评审，非 Claude Code）"
depends: [T-0008, T-0009, T-0010]
scope:
  - docs/tasks/T-0011-character-capability-phase4-package-and-fixtures.md
  - test/fixtures/character-capabilities/cap-fixtures.json
  - test/character-fixtures.test.js
  - test/character-package.test.js
  - tools/character-capabilities/check-package.mjs
  - package.json
  - docs/handoffs/20261201-claude-T-0011.md
---

## 目标

按 `docs/reviews/20261124-character-capability-plan.md` 第 8、9、10 节建立
`CAP-F1`～`CAP-F6` 的版本化共享预期，在 Node 中复用真实运行时完成 Web 侧共享夹具回归，
并增加 `capabilities:package:check`，防止 Web、iOS、Android 的覆盖层包缺文件、内容漂移或 schema 漂移。

## 范围与不做

- 只修改上述 scope；不修改 `public/characters/`、公开覆盖层、`ios/` 或 `android/` 原生工程文件。
- 不修改、暂存或回滚工作区已有的 T-0009、T-0010、原生音频、图标、splash 等未提交内容；本轮 `--no-git-commit`。
- 包门禁始终要求源码与 `dist-app` 一致；原生目录存在时必须一致，不存在时显式报告。
  `--require-native` 将原生目录缺失提升为失败。
- Node 共享夹具不冒充 XCTest、Android WebView 或真机验收；包哈希也不替代原生运行时执行共享夹具。

## 验收标准

- [x] `cap-fixtures.json` 含版本号及第 9 节全部六项 ID 和预期，无缺项或额外项。
- [x] CAP-F1/F2/F4 通过 `CharacterStore`、`CapabilityOverlays`、`PlaybackController` 验证名称、读音、逐笔音频、provisional/pending-listening 状态。
- [x] CAP-F3 保持 8 位中索引 0/5 为 null，6 个已知笔 prepare、未知笔不 prepare，整字一次缺名汇总提示。
- [x] CAP-F5 的 `jú` 文字候选保留且无可用录音，读音不可操作，但全部笔画动画完成。
- [x] CAP-F6 的未知状态、重复/越界索引及 meta/数组矛盾均被真实覆盖层加载器拒绝，不暴露半成品快照。
- [x] 包门禁校验 `manifest.json`、schemaVersion、逐字文件存在性和逐文件 SHA-256；原生目录缺失有明确报告。
- [x] 缺失文件、哈希篡改和版本漂移均有 fail-closed 单测。
- [x] 本任务声明的本地门禁与语法/whitespace 检查通过。
- [ ] iOS/Android 原生共享夹具及真机观察由后续有签名/设备条件的验收完成，本任务不标记完成。

## 验证命令

```bash
node tools/build.mjs --app
npm run test:fixtures
npm run capabilities:package:check
npm run capabilities:package:check -- --require-native
npm run audio:strokes:check
npm run capabilities:check
npm run capabilities:overlays:check
npm run capabilities:readings:check
npm test
npm run build
npm run docs:check
node --check tools/character-capabilities/check-package.mjs
node --check test/character-fixtures.test.js
node --check test/character-package.test.js
git diff --check
```

原生后续验收（本轮不执行，不据此宣称通过）：

```bash
npm run app:sync
npm run app:audio:check
npm run capabilities:package:check -- --require-native
```

iOS 还需在签名可用时运行 XCTest/XCUITest 共享夹具；Android 还需运行 instrumentation + WebView JS
共享夹具，并分别记录自动化与真实设备观察，不能只检查包名或文件哈希。

## 独立评审结论（2026-12-01）

- Reviewer：Antigravity（独立评审，非 Claude Code）
- 结论：**通过（0 Blocker / 0 Major / 0 Minor，Web/Node 与包门禁范围）**
- 核验：`check-package.mjs` 具备路径越界防护、`validateStrokeOverlay` 校验与逐文件 SHA-256 比对；宿主复跑 `check-package.mjs`（`dist-app` 4 个文件一致，原生目录未同步显式提示）及 `test/character-fixtures.test.js` + `test/character-package.test.js` 12/12 通过（`E1`）。iOS/Android 原生端共享夹具与 `app:sync` 仍按既定口径保持未完成状态。

## 相关文档

- `docs/reviews/20261124-character-capability-plan.md`（第 8、9、10 节）
- `docs/tasks/T-0009-character-capability-phase3.md`
- `docs/tasks/T-0010-trad-queue-and-readings.md`
- `docs/templates/handoff.md`
