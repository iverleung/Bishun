import 'dart:convert';
import 'dart:io';

import 'package:bishun/data/glyph.dart';
import 'package:bishun/data/pack_reader.dart';

/// 校验 `glyphs.pack` / `glyphs.idx` 与源 JSON 是否逐字段往返等价。
///
/// 用法（在 `app/` 下）：
///   dart run tool/verify_pack.dart
///   dart run tool/verify_pack.dart --glyphs-dir ../web/public/characters/2.0.1 \
///       --idx assets/pack/glyphs.idx --pack assets/pack/glyphs.pack --report ../tmp/verify-pack.json
///
/// 判定：
/// - 每条记录的笔画数、每笔 op 数与 opcode、每个坐标、medians 每段点数与每个点，都必须等于源 JSON 的量化预期；
/// - 同时对比源 JSON 原始值，容差 |Δ| ≤ 0.125，列出全部超差项（正常应为空）；
/// - 任何一条失败即以退出码 1 结束。
Future<void> main(List<String> argv) async {
  final args = _parseArgs(argv);
  final glyphsDir = Directory(args['glyphs-dir'] ?? '../web/public/characters/2.0.1');
  final idxPath = args['idx'] ?? 'assets/pack/glyphs.idx';
  final packPath = args['pack'] ?? 'assets/pack/glyphs.pack';
  final reportPath = args['report'];

  final report = <String, Object?>{};
  final failures = <String>[];
  final tolerances = <Map<String, Object?>>[];

  final sw = Stopwatch()..start();
  final reader = await PackReader.open(idxPath: idxPath, packPath: packPath);
  report['openMs'] = sw.elapsedMicroseconds / 1000;
  sw.reset();

  final files = glyphsDir
      .listSync()
      .whereType<File>()
      .where((f) => f.path.endsWith('.json'))
      .where((f) => !_nonGlyph.contains(f.uri.pathSegments.last))
      .toList()
    ..sort((a, b) => a.path.compareTo(b.path));

  var expectedCount = 0;
  var decodedCount = 0;
  var coordCount = 0;
  var maxDeviation = 0.0;
  var rounded = 0;
  final probe = <String, Object?>{};

  // 分开计时：读源 JSON 是校验成本，不属于 pack 读取性能。
  var decodeMicros = 0;
  var sourceMicros = 0;
  for (final file in files) {
    final name = file.uri.pathSegments.last;
    final chars = name.substring(0, name.length - '.json'.length).runes.toList();
    if (chars.length != 1) {
      failures.add('$name: 文件名不是单个字符');
      continue;
    }
    final codepoint = chars.first;
    expectedCount++;

    final sourceWatch = Stopwatch()..start();
    final Map<String, dynamic> source;
    try {
      source = jsonDecode(await file.readAsString()) as Map<String, dynamic>;
    } on FormatException catch (error) {
      failures.add('$name: JSON 解析失败 $error');
      continue;
    } finally {
      sourceMicros += sourceWatch.elapsedMicroseconds;
    }

    final packWatch = Stopwatch()..start();
    final Glyph? glyph;
    try {
      glyph = await reader.glyphAt(codepoint);
    } on PackFormatException catch (error) {
      failures.add('$name: ${error.message}');
      continue;
    } finally {
      decodeMicros += packWatch.elapsedMicroseconds;
    }
    if (glyph == null) {
      failures.add('$name: pack 未收录 U+${codepoint.toRadixString(16)}');
      continue;
    }
    decodedCount++;

    final expectedStrokes = <List<_ExpectedOp>>[];
    for (final svg in (source['strokes'] as List).cast<String>()) {
      expectedStrokes.add(_parseStroke(svg, name));
    }
    final expectedMedians = (source['medians'] as List)
        .map((segment) => (segment as List).map((p) => (p as List).map((v) => (v as num).toDouble()).toList()).toList())
        .toList();

    if (glyph.strokes.length != expectedStrokes.length) {
      failures.add('$name: 笔画数 ${glyph.strokes.length} ≠ ${expectedStrokes.length}');
      continue;
    }
    if (glyph.medians.length != expectedMedians.length) {
      failures.add('$name: medians 段数 ${glyph.medians.length} ≠ ${expectedMedians.length}');
      continue;
    }

    for (var s = 0; s < expectedStrokes.length; s++) {
      final actualOps = glyph.strokes[s];
      final expectedOps = expectedStrokes[s];
      if (actualOps.length != expectedOps.length) {
        failures.add('$name: 第 $s 笔 op 数 ${actualOps.length} ≠ ${expectedOps.length}');
        continue;
      }
      for (var o = 0; o < expectedOps.length; o++) {
        final actual = actualOps[o];
        final expect = expectedOps[o];
        if (actual.op != expect.op) {
          failures.add('$name: 第 $s 笔第 $o 个 opcode ${GlyphOpcode.name(actual.op)} ≠ ${GlyphOpcode.name(expect.op)}');
          continue;
        }
        for (var c = 0; c < expect.coords.length; c++) {
          coordCount++;
          final srcValue = expect.coords[c];
          final quantized = (srcValue * 4).round() / 4;
          if (actual.coords[c] != quantized) {
            failures.add('$name: 第 $s 笔第 $o 个 op 坐标 $c：解码 ${actual.coords[c]} ≠ 量化预期 $quantized');
            continue;
          }
          final deviation = (actual.coords[c] - srcValue).abs();
          if (deviation > maxDeviation) maxDeviation = deviation;
          if (deviation > 1e-9) {
            rounded++;
            if (deviation > 0.125) {
              tolerances.add({'file': name, 'kind': 'stroke', 'src': srcValue, 'got': actual.coords[c]});
            }
          }
          _recordProbe(probe, name, srcValue, actual.coords[c]);
        }
      }
    }

    for (var m = 0; m < expectedMedians.length; m++) {
      final actualPoints = glyph.medians[m];
      final expectedPoints = expectedMedians[m];
      if (actualPoints.length != expectedPoints.length) {
        failures.add('$name: 第 $m 段点数 ${actualPoints.length} ≠ ${expectedPoints.length}');
        continue;
      }
      for (var p = 0; p < expectedPoints.length; p++) {
        for (var axis = 0; axis < 2; axis++) {
          coordCount++;
          final srcValue = expectedPoints[p][axis];
          final quantized = (srcValue * 4).round() / 4;
          final actual = actualPoints[p][axis];
          if (actual != quantized) {
            failures.add('$name: 第 $m 段第 $p 点 axis $axis：解码 $actual ≠ 量化预期 $quantized');
            continue;
          }
          final deviation = (actual - srcValue).abs();
          if (deviation > maxDeviation) maxDeviation = deviation;
          if (deviation > 1e-9) {
            rounded++;
            if (deviation > 0.125) {
              tolerances.add({'file': name, 'kind': 'median', 'src': srcValue, 'got': actual});
            }
          }
          _recordProbe(probe, name, srcValue, actual);
        }
      }
    }
  }
  report['decodeMs'] = decodeMicros / 1000;
  report['sourceJsonMs'] = sourceMicros / 1000;
  report['decodeMsPerGlyph'] = expectedCount == 0 ? 0 : decodeMicros / 1000 / expectedCount;

  // 随机访问：分布均匀取 200 个码位，走「二分查序 + 定位读」，覆盖真实取字路径。
  final randomWatch = Stopwatch()..start();
  const probeCount = 200;
  for (var i = 0; i < probeCount; i++) {
    final ordinal = (reader.glyphCount - 1) * i ~/ (probeCount - 1);
    final codepoint = reader.codepointAtOrdinal(ordinal);
    if (reader.ordinalOf(codepoint) != ordinal) {
      failures.add('二分查序不符：U+${codepoint.toRadixString(16)} 期望 $ordinal');
    }
    final glyph = await reader.glyphAt(codepoint);
    if (glyph == null || glyph.strokeCount <= 0) {
      failures.add('随机读 U+${codepoint.toRadixString(16)}：笔画数为 0 或未收录');
    }
  }
  // 未收录码位必须返回 null，而不是撞到相邻字。
  if (await reader.glyphAt(0x1F600) != null) failures.add('未收录码位 U+1F600 竟然读到字形');
  report['randomAccessMs'] = randomWatch.elapsedMicroseconds / 1000;

  await reader.close();

  report['indexedGlyphs'] = expectedCount;
  report['decodedGlyphs'] = decodedCount;
  report['coordinates'] = coordCount;
  report['roundedCoordinates'] = rounded;
  report['maxDeviation'] = maxDeviation;
  report['toleranceViolations'] = tolerances;
  report['probe'] = probe;
  report['failures'] = failures;

  if (reportPath != null) {
    final file = File(reportPath);
    file.parent.createSync(recursive: true);
    file.writeAsStringSync('${const JsonEncoder.withIndent('  ').convert(report)}\n');
  }

  stdout.writeln('字数：期望 $expectedCount，解码 $decodedCount');
  stdout.writeln('坐标：$coordCount 个，被取整 $rounded 个，最大偏差 ${maxDeviation.toStringAsFixed(6)}');
  stdout.writeln('耗时：打开 ${report['openMs']} ms，全量读 pack ${report['decodeMs']} ms'
      '（每字 ${(report['decodeMsPerGlyph'] as double).toStringAsFixed(3)} ms），'
      '读源 JSON ${report['sourceJsonMs']} ms，随机读 $probeCount 次 ${report['randomAccessMs']} ms');
  stdout.writeln('抽查 斃/瀉 的 4 个值：${jsonEncode(probe)}');
  if (tolerances.isNotEmpty) {
    stderr.writeln('✗ ${tolerances.length} 个坐标超出 0.125 容差');
  }
  if (failures.isNotEmpty) {
    stderr.writeln('✗ ${failures.length} 条失败：');
    for (final failure in failures.take(20)) {
      stderr.writeln('  $failure');
    }
    if (failures.length > 20) stderr.writeln('  … 另有 ${failures.length - 20} 条');
    exitCode = 1;
    return;
  }
  stdout.writeln('✓ 全量逐字段往返等价');
}

const _nonGlyph = {'manifest.json', 'checksums.json', 'ARPHICPL.TXT', 'SOURCE.txt'};

/// 记录 斃(U+6583)、瀉(U+7009) 中需要取整的 4 个源值，供报告抽查。
void _recordProbe(Map<String, Object?> probe, String file, double srcValue, double got) {
  final key = file.substring(0, file.length - '.json'.length);
  if (key != '斃' && key != '瀉') return;
  final targets = <double>[367.22222222222223, 326.44444444444446, 509.8888888888889, 328.33333333333337];
  for (final target in targets) {
    if ((srcValue - target).abs() < 1e-9) {
      probe['$key:${target.toStringAsFixed(6)}'] = got;
    }
  }
}

class _ExpectedOp {
  _ExpectedOp(this.op, this.coords);
  final int op;
  final List<double> coords;
}

const _arity = [0, 2, 2, 4, 6];
const _opcodeByName = {'Z': 0, 'M': 1, 'L': 2, 'Q': 3, 'C': 4};

/// 与打包脚本同一套解析规则；出现未知命令直接抛出（由调用方收集为失败）。
List<_ExpectedOp> _parseStroke(String svg, String name) {
  final tokens = RegExp(r'[A-Za-z]|-?(?:\d+\.?\d*|\.\d+)').allMatches(svg).map((m) => m.group(0)!).toList();
  final ops = <_ExpectedOp>[];
  var pending = <double>[];
  String? current;

  void flush() {
    if (current == null) return;
    final arity = _arity[_opcodeByName[current]!];
    if (pending.length != arity) {
      throw FormatException('$name: 命令 $current 期望 $arity 个坐标，收到 ${pending.length}');
    }
    ops.add(_ExpectedOp(_opcodeByName[current]!, pending));
    pending = <double>[];
  }

  for (final token in tokens) {
    final isCommand = RegExp(r'^[A-Za-z]$').hasMatch(token);
    if (isCommand) {
      final upper = token.toUpperCase();
      final opcode = _opcodeByName[upper];
      if (opcode == null) throw FormatException('$name: 不支持的命令 $token');
      flush();
      if (opcode == GlyphOpcode.z) {
        ops.add(_ExpectedOp(GlyphOpcode.z, const <double>[]));
        current = null;
      } else {
        current = upper;
      }
    } else {
      if (current == null) throw FormatException('$name: 坐标前没有命令');
      pending.add(double.parse(token));
    }
  }
  flush();
  return ops;
}

Map<String, String> _parseArgs(List<String> argv) {
  final args = <String, String>{};
  for (var i = 0; i < argv.length; i++) {
    final arg = argv[i];
    if (arg.startsWith('--')) {
      final key = arg.substring(2);
      if (i + 1 >= argv.length) {
        throw ArgumentError('参数 $arg 缺少值');
      }
      args[key] = argv[++i];
    } else {
      throw ArgumentError('未知参数：$arg');
    }
  }
  return args;
}
