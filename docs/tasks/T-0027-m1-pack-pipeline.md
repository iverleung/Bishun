---
id: T-0027
title: M1 二进制 pack 管线与 Dart 侧读字骨架
status: in-review
owner: "Doubao/doubao"
reviewer: ""
depends: [T-0026]
scope:
  - web/tools/app-pack/
  - app/lib/data/
  - app/lib/ui/pack_probe_page.dart
  - app/lib/main.dart
  - app/tool/
  - app/pubspec.yaml
  - package.json
  - web/package.json
  - docs/tasks/T-0027-m1-pack-pipeline.md
---

# T-0027：M1 二进制 pack 管线与 Dart 侧读字骨架

## 背景

M0 基线（T-0025）与 Flutter 骨架（T-0026）已提交。本卡落 M1：把 `web/public/characters/2.0.1/` 的 9,574 个单字 JSON 打成 `glyphs.pack` / `glyphs.idx`，并在 `app/` 内跑通「首启装包 → 按码位取字」。

工具链：`~/dev/flutter`（Flutter 3.50.1 stable / Dart 3.14.0），未入全局 PATH。`flutter test` 不退出问题见 `ISS-0006`，故本卡的可执行验收全部走 `dart run tool/*.dart`，不依赖 `flutter test`。

## 任务

1. `web/tools/app-pack/build-pack.mjs`：扫描字形目录 → 量化 → 逐条 deflate → 写 pack / idx / 元信息；打包期即做全量往返校验。
2. `app/lib/data/`：`glyph.dart`（数据结构）、`pack_reader.dart`（索引二分 + 随机读 + 反序列化）、`pack_store.dart`（首启复制到沙盒 + sha256 校验）。
3. `app/tool/verify_pack.dart`：全量 9,574 条逐字段往返等价，输出量化报告。
4. `app/tool/self_check_reader.dart`：异常分支自检（magic/版本/长度/截断/deflate 损坏/opcode 越界/尾部多余/未收录）。
5. 骨架入口：`main.dart` + `ui/pack_probe_page.dart`，显示装包结果与抽样字的笔画数。

## 格式决策（新增，补方案 2.4 未定项）

- **校验和与版本标记的承载**：打包时额外产出 `assets/pack/pack-meta.json`，含 `format`/`version`/`count`/`pack{bytes,sha256}`/`idx{bytes,sha256}`/`quantization`。App 首启复制后按它比对 sha256，写成沙盒标记 `Documents/pack/pack.ok`。**不看 mtime**——App 升级会换 assets 但沙盒文件 mtime 不变，只看时间戳会把旧包当新包。
- **索引不解析成 Map**：按方案 2.4，`glyphs.idx` 原样常驻 `ByteData`（114,898 B），按码位二分。9,574 条若建 Map 会多分配数千对象，与「冷启动只吃 115 KB」的设计目标冲突。
- **写入用「临时文件 + rename」**：中途被杀不会留下半个 pack 被下轮误判为已安装。

## 实测结果（2026-12-04，E1）

### 产物

| 项 | 实测 | 验收上限 | 结论 |
|---|---|---|---|
| 入包字数 | 9,574 | 9,574 | 通过 |
| `glyphs.pack` | 10,895,287 B（10.39 MiB） | 10.6 MB | 通过（余量 220 KB） |
| `glyphs.idx` | 114,898 B（112.2 KiB） | 120 KB | 通过（余量 8 KB） |
| 许可文件 | `ARPHICPL.TXT` 6,900 B、`SOURCE.txt` 260 B 随包落盘 | 必须保留 | 通过 |

跳过 4 个非字形文件：`manifest.json`、`checksums.json`、`ARPHICPL.TXT`、`SOURCE.txt`（后两个复制到输出目录）。

sha256：pack `43d897b9dbc06d6df102935b31414621e72d0617bff1b38532187241579fac80`，idx `ea582387db8ae71702ce5b72eac6ca3234b3886727e8c81b141b413fc74b140c`。**同一输入连跑两次字节完全一致**（E1），产物可复现。

### 量化

- 坐标总数 **6,494,878**（stroke 5,236,362 + median 1,258,516），与方案 2.3 的记录数吻合（此前未复核的 median 计数本轮已实测）。
- 偏差为 0 的坐标 **6,494,874 个，占 99.999938%**；被取整 **4 个**，最大偏差 **0.111111**。
- 4 个被取整值全部落在 `斃`/`瀉`，与方案预测一致：

| 字 | 源值 | 量化后 | 偏差 |
|---|---|---|---|
| 斃 | 367.22222222222223 | 367.25 | 0.027778 |
| 斃 | 326.44444444444446 | 326.50 | 0.055556 |
| 瀉 | 509.88888888888890 | 510.00 | 0.111111 |
| 瀉 | 328.33333333333337 | 328.25 | 0.083333 |

- 值域：stroke −119 ~ 1023、median −96 ~ 1014，均在 `|v| ≤ 1200` 断言内。
- 非整数源坐标：stroke **70** 个（全为 `.5`）、median **46** 个；`.5`/`.25`/`.75` 在 1/4 定点下可精确表示，不产生偏差，故被取整的仍只有那 4 个 1/9 尾数。

### 与方案记载不符的两处（须回写方案 2.3）

1. 方案记「stroke 路径含 −42」，实测最小值是 **−119**。断言 `|v| ≤ 1200` 仍安全，但记录值不准确。
2. 方案只提到 medians 有非整数，实测 **stroke 也有 70 个 `.5`**。1/4 定点下无偏差，但扫描口径应更新。

### 往返等价

`dart run tool/verify_pack.dart`：9,574/9,574 全部通过，6,494,878 个坐标逐字段（笔画数、每笔 op 数、opcode、每个坐标、每段点数、每个点）与「量化后的预期」完全相等；与原始 JSON 值的偏差清单为空（无一项超 0.125）。

### 耗时（桌面 macOS，JIT，E1；**非真机指标**）

| 段 | 实测 |
|---|---|
| 打开索引 + 句柄 | 7.3 ms |
| 全量读 pack（9,574 字） | 389 ms，均 0.041 ms/字 |
| 随机读 200 次（二分 + 定位读） | 7.8 ms，均 0.039 ms/次 |
| 读源 JSON（校验用，不属 App 路径） | 1,232 ms |

不含：首启从 assets 复制 10.4 MB 到沙盒（方案记 ≈200 ms，仍属 E3，需真机实测）。

### 异常分支自检

`dart run tool/self_check_reader.dart` → **10/10 通过**，覆盖：正常读取（二分首/中/末命中、坐标 1/4 还原）、magic 不符、版本不符、idx 长度与条目数不符、idx 过短、记录读取不足长度、deflate 解压失败、未知 opcode、记录尾部多余字节、记录结构被截断。

> 教训沿用 T-0025 R1：只跑「一致」路径不算自证。本卡的 `verify_pack.dart` 只覆盖正例，负例单独用 `self_check_reader.dart` 触发。

## 验收对照（方案第 5 节 M1）

| # | 验收项 | 状态 |
|---|---|---|
| ① | 9,574 条全部入包，非字形文件跳过，许可文件随包保留 | **通过**（E1） |
| ② | pack ≤ 10.6 MB、idx ≤ 120 KB | **通过**（10.39 MiB / 112.2 KiB） |
| ③ | 全量逐字段往返等价 + 0.125 容差偏差清单 | **通过**（E1，无超差项） |
| ④ | 量化报告含全库统计与 `斃`/`瀉` 的 4 个值 | **通过**（E1） |
| ⑤ | 真机测冷读/热读/解压/对象构造四段 | **未做（E4）**，本机无 iOS 模拟器、Android 未接受 licenses；桌面数字不能替代 |

## 未决项

1. **`app/assets/pack/` 是生成物且不入库**（根 `.gitignore` 已忽略）。`pubspec.yaml` 已声明该目录，因此**干净克隆直接 `flutter build` 会因目录缺失失败**。当前口径：先 `npm run pack:glyphs` 再构建。是否改为「构建前置自动生成」待定。
2. 真机四段耗时（验收⑤）仍未取得。
3. `flutter analyze` 剩 2 条 `package:flutter/material.dart` 已弃用的 info（Flutter 3.50 建议迁到 `material_ui` 包）。该包不在 SDK 内、需外引，M1 不为它改架构。

## 变更文件

- 新增：`web/tools/app-pack/build-pack.mjs`、`app/lib/data/{glyph,pack_reader,pack_store}.dart`、`app/lib/ui/pack_probe_page.dart`、`app/tool/{verify_pack,self_check_reader}.dart`
- 修改：`app/lib/main.dart`（模板计数器 → pack 自检入口）、`app/pubspec.yaml`（assets + crypto + path_provider）、根与 `web` 的 `package.json`（`pack:glyphs` / `pack:quantize`）
- 删除：`app/test/widget_test.dart`（模板计数器测试，随入口替换失效；M2 补真实 widget 测试）
