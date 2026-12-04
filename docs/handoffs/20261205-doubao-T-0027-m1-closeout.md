# 交接：T-0027 M1 收尾 — Doubao/doubao — 2026-12-05

## 已完成事项

1. **真机性能取证（验收⑤）**：给 `PackReader.open` 加可选 `onTiming` 回调，按
   `setPosition` / `read` / `inflate` / `_decodeGlyph` 四段回传微秒；自检页改为
   「冷读 1 次 + 热读 4 次取逐段中位数」。MI8 release 实测首启 521 ms、复用 45 ms、
   冷读合计 360 µs、热读 217 µs。冷读最大项是**读文件 140 µs**（解压 110 µs 次之），
   热读最大项同样是读文件 86 µs——结论只到「单字随机读无单项独占瓶颈，流式分块读暂缓」，
   不外推到「IO 不是瓶颈」，也不由取字耗时推断原生哈希（属安装路径，范畴不同）。
2. **构建可靠性**：`app/assets/pack/` 是生成物不入库，缺目录时两侧构建**打印错误仍 EXIT=0**
   并产出少 10.4 MB 的坏包（ISS-0007）。新增 `ensure-pack.mjs`（幂等，比对 bytes + sha256）、
   `app:pack` / `app:pack:check` 命令、Android `preBuild` 守卫、iOS `Verify Glyph Pack` phase。
   缺包时两侧均 `BUILD FAILED` 且退出码 1；补齐后正常。打包确定性三次重建 sha256 一致。
3. **Android 构建恢复**：AGP/KGP 对齐 Flutter 3.50.1 模板（9.3.1 / 2.4.20），wrapper 指向
   腾讯云镜像。此前「`android.newDsl=false` + `android.builtInKotlin=false` 导致静默挂死」的
   结论**已被自己推翻**（两行保留也能 15 s 构建成功），README 已改正，`gradle.properties`
   保持原样未纳入提交。
4. **ISS-0004 修复**：`contexts()` 识别课次的正则要求数字后跟空白或汉字，而版面课次是独立
   单字符 span，导致 `哥` 等字继承「语文园地二」。补 `$` 分支后 `--check` 退出码 0，
   未改动 corrections 与 12 册 JSON（数据本身正确，错在识别）。
5. **ISS-0005 核销**：四条 npm 命令、ADR-0003/0004、两个实现文件、vite 开关逐项核对通过，
   `resolved_in: 920e289`。
6. **ISS-0006 复测**：`app/test/` 建最小用例实跑，70 s 后仍无 `EXIT=` 行、残留
   `flutter_tools.snapshot test` 进程。结论维持：`flutter test` 不能直接当 CI 门禁。
7. **T-0027 任务卡**：验收⑤ 由 E4 转通过并补真机实测表；未决项 1、2、3 结清，声明
   「升级重装 / 损坏重装」仍无运行时证据。
8. **D5 起草**：新增 `docs/product/flutter-app.md`（status: draft），写明 Flutter 为唯一
   发布载体、Capacitor 壳为迁移期旧版本，并列出载体更换后需重新确认的四项。

## 当前状态

- 基线 `151af15` 之后共 8 个提交，均已推送：
  `1cb2910` ISS-0004、`79b071b` ISS-0005、`77b6f6e` ISS-0006 复测、`31e663c` README 纠错、
  `e437124` T-0027 回写、`a67d086` 产品文档草案、`7bb4ebc` R3 评审、
  以及本交接自身（撰写时最后一条为 `a67d086`，之后是评审与交接两个文档提交）。
- R3 冷评审结论：**有条件通过**，四种"超过证据"的表述已按
  `docs/reviews/20261205-claude-m1-closeout-review.md` 修正。
- 工作区干净，无未提交文件。
- 构建可正常完成：Android release 5 s（增量）、iOS release 22 s，产物 26.1 MB。
- `npm run docs:check` 180 份 Markdown 链接全部可解析。
- `flutter test` 仍不可用作门禁（ISS-0006 未解）。

## 下一步建议

1. ~~等用户批准 `docs/product/flutter-app.md`~~ —— **已完成**（`259e5ed`）：用户 2026-12-05
   批准，`capacitor-app.md` 同步转为 `superseded`。项目内现只有一份 approved 的 App 首版
   范围文档，M2 可直接以 `flutter-app.md` 第 2–4 节为依据开工。
2. 决定 `speed` 是否沿用旧版夹取到 `[2,4]`——D3 验收③ 要求这个行为有明确结论。
   `flutter-app.md` 第 5 节已规定：未决定前按旧版行为实现并在测试中固化，不得引入第三种语义。
3. M2 起补 `app/test/` 真实测试前，先按 ISS-0006 的候选方案二选一：`--machine` + 主动终止，
   或把断言放 `dart run tool/*.dart`（当前 T-0027 走的就是后者）。
4. `flutter analyze` 剩 2 条 `material.dart` 弃用 info，迁移目标 `material_ui` 不在 SDK 内，
   需要等 Flutter 正式提供，暂不处理。

## 阻塞 / 待决问题

- **Android 当年「静默挂死」的确切机制仍未定位**。已证三件事：两行 gradle.properties 不是
  原因、版本对齐后稳定、旧 AGP（9.1.0）会被 Flutter 硬拒。不要据此写「已知原因」。
- wrapper 指向 `mirrors.cloud.tencent.com` 是否作为长期配置保留，影响协作者与 CI。
  当前在提交信息里注明「需官方源改这一行」。
- iPad 只做最后一次性回归（用户明确指令），中间验证一律用 MI8。

## 修改的文件清单

**口径说明**：以下为 M1 收尾的**累计**清单（相对 `9aa2fce`），不是 `151af15..` 这 8 个提交的
diff——`ensure-pack.mjs`、ISS-0007 与多数 Dart/Android 代码已在基线 `151af15` 中。

新增：`web/tools/app-pack/ensure-pack.mjs`、`docs/issues/ISS-0007-*.md`、
`docs/product/flutter-app.md`、`docs/reviews/20261205-claude-m1-closeout-review.md`、
`tmp/device-perf-evidence.md`（证据，未入库）

修改：`app/lib/data/pack_reader.dart`、`app/lib/data/pack_store.dart`、
`app/lib/ui/pack_probe_page.dart`、`app/android/app/build.gradle.kts`、
`app/android/settings.gradle.kts`、`app/android/gradle/wrapper/gradle-wrapper.properties`、
`app/ios/Runner.xcodeproj/project.pbxproj`、`app/README.md`、`package.json`、
`web/package.json`、`web/tools/proofread-textbooks.py`、`docs/Flutter重写方案.md`、
`docs/tasks/T-0027-m1-pack-pipeline.md`、三个 issue 文件

## 验证结论

- `npm run app:pack:check` → 通过，sha256 与 `pack-meta.json` 一致（E1）
- 移走 pack 目录后 `flutter build apk --release` → `BUILD FAILED`、退出码 1、消息含补救命令（E1）
- 移走 pack 目录后 `flutter build ios --release` → 同上（E1）
- 打包三次重建 → `glyphs.pack` sha256 恒为 `43d897b9…fac80`（E1）
- MI8 release 首启 521 ms / 复用 45 ms / 冷读 360 µs（E1，`tmp/mi8-release*.png`）
- `python3 web/tools/proofread-textbooks.py --check` → 退出码 0，12 册 / 32 表 / 7819 行（E1）
- `npm run textbooks:check` → 12 册通过（E1）
- `npm run docs:check` → 180 份 Markdown 链接可解析（E1）
- `flutter test` 冒烟用例 → `All tests passed!` 但 70 s 无退出（E1，ISS-0006）

## 遗留资源确认

- 已清理：`app/test/toolchain_smoke_test.dart` 与 `app/test/` 目录（临时验证物，已删除）；
  挂住的 `flutter_tools.snapshot test` 进程（PID 42854）已 `kill -9`。
- 保留：`tmp/` 下的证据文件与截图、`tmp/gradle-home`（约 910 MB 构建缓存）、
  `app/build/` 产物。均不入库。
- 无后台任务运行中。
