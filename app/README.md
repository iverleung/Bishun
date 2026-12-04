# bishun — Flutter 工程

汉字笔顺与拼音 App 的 Flutter 重写工程。方案见 `docs/Flutter重写方案.md`，
任务与评审见 `docs/tasks/`、`docs/reviews/`。平台工程为 `app/ios`、`app/android`，
不要与根目录下旧的 `capacitor/` 壳混淆。

## 首次构建：先补字形包

字形包（`assets/pack/glyphs.pack` 10.39 MiB、`glyphs.idx` 112.2 KiB）是**构建产物**，
按约定不入 Git（根 `.gitignore` 的 `app/assets/pack/`），但 `pubspec.yaml` 把它声明为 asset。
干净克隆后必须先补齐，否则构建无法通过。

Flutter 本身**不会**因此失败：它只打印 `unable to find directory entry in pubspec.yaml`，
然后照常产出缺 asset 的包（实测 iOS 产物从 26.1 MB 掉到 15.1 MB，装上才在首启报错）。
所以两侧各加了一道守卫，缺包时直接失败并给出补救命令：

- Android：`app/android/app/build.gradle.kts` 的 `preBuild` 检查（只查文件存在性，不依赖 node）
- iOS：`Runner` target 的 `Verify Glyph Pack` build phase（排在 Flutter 的 `Run Script` 之前）

在仓库根执行一次即可补齐：

```
npm run app:pack
```

该命令是幂等的：目录齐备且与 `pack-meta.json` 的字节数、sha256 一致时只校验并跳过；
缺失或不一致才全量重建（9574 字，约 5 秒）。只想检查不想写文件时用 `npm run app:pack:check`
（CI 用这个）。

打包是确定性的：同一份字库重跑会得到逐字节相同的 `glyphs.pack` / `glyphs.idx`，
可直接用 `pack-meta.json` 里的 sha256 比对。

需要强制全量重建时仍可用 `npm run pack:glyphs`。

## 构建

```
cd app
flutter build apk --release      # Android
flutter build ios --release      # iOS（需 Xcode 已登录 Apple ID）
```

Android 构建依赖 Maven 访问，如果所在网络拉 `dl.google.com` 很慢，需自行配置
`GRADLE_USER_HOME`（仓库镜像与缓存）。AGP / Gradle / KGP 版本须与当前 Flutter 的
模板下限对齐——AGP 低于下限时 Flutter 会直接拒绝构建（如 9.1.0 报
`lower than Flutter's minimum supported version of 9.1.1`）。

`app/android/gradle.properties` 里的 `android.newDsl=false` 与
`android.builtInKotlin=false` 是 Flutter migrator 写入的，**保持原样**。它们是排查中最早的
怀疑对象，但在 Gradle 9.5.0 + AGP 9.3.1 + KGP 2.4.20 下保留这两行 `assembleDebug` 15 s 成功，
因此**不能认定这两行是挂起原因**（也不能排除它与旧版本组合、daemon 状态或缓存的交互——
根因始终未定位）。遇到挂住可以先停 daemon 重试，属低风险排查建议，**未验证必然有效**；
若仍挂，保留 `--console=plain` 日志并按未定位问题处理，不要改这两行。

## 性能验收口径

**iOS 真机性能数字一律取 release 或 profile 构建。** iOS 14+ 的 debug 包只能由 Flutter
tooling 或 Xcode 启动（单独点图标会被系统拦下），必然附带调试器与 debug JIT，首启会慢两个
数量级——实测同一台 iPad 的 release 首启 112–221 ms、debug 首启 41910 ms。Android debug
可以脱离调试器运行，但仍受 JIT 影响（MI8 首启 debug 1662 ms / release 521 ms）。

自检页（`lib/ui/pack_probe_page.dart`）显示首启装包、打开索引与取字四段耗时；四段采用
「冷读 1 次 + 热读 4 次取中位数」的口径，单次采样会被 GC 与调度抖动污染。

## 自检

```
cd app
dart run tool/self_check_reader.dart    # 15 条读端分支自检
```

`app/test/` 目录当前不存在（模板的计数器测试随入口替换删除）。在补真实 widget 测试前，
注意 `flutter test` 在本机通过后不退出（`docs/issues/ISS-0006-flutter-test-does-not-exit.md`），
不能直接当 CI 门禁；本工程的可执行验收一律走上面的 `dart run tool/*.dart`。
