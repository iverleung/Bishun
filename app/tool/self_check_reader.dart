import 'dart:convert';
import 'dart:io';
import 'dart:typed_data';

import 'package:bishun/data/glyph.dart';
import 'package:bishun/data/pack_reader.dart';
import 'package:bishun/data/quantize.dart';

/// `pack_reader.dart` 的负例自检：正例由 `tool/verify_pack.dart` 用全量 9,574 字覆盖，
/// 这里专门触发异常分支——magic / 版本 / 长度不符、记录截断、deflate 损坏、
/// opcode 越界、记录尾部多余字节、未收录码位、二分命中与未命中。
///
/// 用法（在 `app/` 下）：`dart run tool/self_check_reader.dart`
/// 任一用例未按预期通过即退出码 1。
///
/// 覆盖范围：原 10 条（正例 + 9 条记录/头部异常）、无序索引样本 1 条、
/// 量化 tie / 容差边界 / 门禁注入 3 条、并发读 1 条。这是「所列」分支，
/// 不代表全部可能的损坏形态（缺文件、非法 ordinal 等仍未覆盖）。
Future<void> main() async {
  final tmp = Directory('../tmp/self-check-reader');
  if (tmp.existsSync()) tmp.deleteSync(recursive: true);
  tmp.createSync(recursive: true);

  final harness = _Harness(tmp);
  await harness.run();
  tmp.deleteSync(recursive: true);

  final failures = harness.failures;
  if (failures.isNotEmpty) {
    stderr.writeln('✗ ${failures.length} 条未通过：');
    for (final failure in failures) {
      stderr.writeln('  $failure');
    }
    exitCode = 1;
    return;
  }
  stdout.writeln('✓ ${harness.passed} 条自检通过（覆盖所列分支，非全部损坏形态）');
}

const int _sampleCodepoint = 0x6C38; // 永

class _Harness {
  _Harness(this.tmp);

  final Directory tmp;
  final List<String> failures = <String>[];
  int passed = 0;

  void _pass() => passed++;
  void _fail(String message) => failures.add(message);

  Future<void> run() async {
    // ---- 正常记录：2 笔、2 段中线、3 个码位 ----
    final good = _buildGood();

    // ---- 正例 ----
    await _expectOk('正例：正常打开并取字', good, (reader) async {
      if (reader.glyphCount != good.codepoints.length) {
        throw 'glyphCount ${reader.glyphCount} ≠ ${good.codepoints.length}';
      }
      for (var i = 0; i < good.codepoints.length; i++) {
        if (reader.ordinalOf(good.codepoints[i]) != i) throw '二分序号 $i 不符';
      }
      final glyph = await reader.glyphAt(good.codepoints[1]);
      if (glyph == null) throw '取字返回 null';
      if (glyph.strokeCount != 2) throw '笔画数 ${glyph.strokeCount}';
      if (glyph.strokes[1].length != 2) throw '第 1 笔命令数 ${glyph.strokes[1].length}';
      if (glyph.strokes[1][1].op != GlyphOpcode.z) throw 'Z 命令缺失';
      if (glyph.strokes[0][0].coords.join(',') != '1.0,2.0') throw '首笔坐标 ${glyph.strokes[0][0].coords}';
      if (glyph.medians[1][1].join(',') != '5.0,6.0') throw '中线末点 ${glyph.medians[1][1]}';
      if (reader.contains(0x1F600)) throw '未收录码位竟然 contains';
    });

    // ---- idx 头部异常 ----
    final badMagic = Uint8List.fromList(good.idx);
    badMagic.setRange(0, 4, ascii.encode('BIX1'));
    await _expectError('负例：magic 不符', _variant('magic', {'glyphs.idx': badMagic, 'glyphs.pack': good.pack}),
        (message) => message.contains('magic'));

    final badVersion = Uint8List.fromList(good.idx);
    badVersion.buffer.asByteData().setUint16(4, 2, Endian.little);
    await _expectError('负例：版本不符', _variant('version', {'glyphs.idx': badVersion, 'glyphs.pack': good.pack}),
        (message) => message.contains('版本'));

    final shortIdx = Uint8List.fromList(good.idx.sublist(0, good.idx.length - 12));
    await _expectError('负例：idx 长度与条目数不符', _variant('shortidx', {'glyphs.idx': shortIdx, 'glyphs.pack': good.pack}),
        (message) => message.contains('idx 长度'));

    await _expectError('负例：idx 过短', _variant('tinyidx', {'glyphs.idx': Uint8List(6), 'glyphs.pack': good.pack}),
        (message) => message.contains('不足 10 字节'));

    // ---- 记录异常 ----
    // 单条变体：offset 推到 pack 末尾之后，read() 拿不到声明长度。
    final singleIdx = _singleEntryIdx(_sampleCodepoint, good.pack.length + 100, 20);
    await _expectError('负例：记录读取不足长度',
        _variant('shortread', {'glyphs.idx': singleIdx, 'glyphs.pack': good.pack}),
        (message) => message.contains('记录读到'));

    final brokenPack = Uint8List.fromList(good.pack);
    brokenPack.fillRange(0, brokenPack.length, 0xFF);
    await _expectError('负例：deflate 解压失败',
        _variant('deflate', {'glyphs.idx': good.idx, 'glyphs.pack': brokenPack}),
        (message) => message.contains('deflate'));

    // 首个 opcode 改成 9：解压后布局为 u16 strokeCount | u16 medianCount | u16 opCount | u8 op。
    final badOpcode = _rewrite(good, (bytes) => bytes[6] = 9);
    await _expectError('负例：未知 opcode', badOpcode, (message) => message.contains('未知 opcode'));

    final trailing = _rewrite(good, (bytes) {}, append: 3);
    await _expectError('负例：记录尾部多余字节', trailing, (message) => message.contains('解析消耗'));

    final truncatedStructure = _rewrite(good, (bytes) {}, truncate: 4);
    await _expectError('负例：记录结构被截断', truncatedStructure, (message) => message.contains('越界'));

    // 索引码位必须严格递增，否则二分不成立。
    final unordered = Uint8List.fromList(good.idx);
    final unorderedData = unordered.buffer.asByteData();
    final first = unorderedData.getUint32(10, Endian.little);
    unorderedData.setUint32(10, unorderedData.getUint32(22, Endian.little), Endian.little);
    unorderedData.setUint32(22, first, Endian.little);
    await _expectOk('负例样本：索引无序仍可打开（顺序校验在 verify_pack 内）', _Record(idx: unordered, pack: good.pack, codepoints: const [_sampleCodepoint]), (reader) async {
      // 打开层不校验顺序是既定设计（见评审 S2 的处置），这里只确认打乱后仍能读，不崩。
      final glyph = await reader.glyphAtOrdinal(0);
      if (glyph.strokeCount != 2) throw '打乱索引后首条读取异常';
    });

    // 量化 tie 规则必须与 Node 端 Math.floor(4v + 0.5) 一致。
    _check('量化：半格向 +∞（与 JS 一致，不是 Dart round）', () {
      if (Quantize.encode(-0.125) != 0) throw 'encode(-0.125) = ${Quantize.encode(-0.125)}，期望 0';
      if (Quantize.encode(0.125) != 1) throw 'encode(0.125) = ${Quantize.encode(0.125)}，期望 1';
      if (Quantize.encode(-0.375) != -1) throw 'encode(-0.375) = ${Quantize.encode(-0.375)}，期望 -1';
      if (Quantize.encode(0.375) != 2) throw 'encode(0.375) = ${Quantize.encode(0.375)}，期望 2';
      if (Quantize.decode(Quantize.encode(367.22222222222223)) != 367.25) throw '斃 值还原不符';
    });

    _check('容差：0.125 通过、0.1251 失败（门禁会变红）', () {
      if (!Quantize.withinTolerance(1.125, 1.0)) throw '偏差恰好 0.125 应通过';
      if (!Quantize.withinTolerance(0.875, 1.0)) throw '负向偏差 0.125 应通过';
      if (Quantize.withinTolerance(1.1251, 1.0)) throw '偏差 0.1251 应判超差';
      if (Quantize.withinTolerance(0.25, 0.0)) throw '偏差 0.25 应判超差';
    });

    // 故障注入：verify_pack 用的就是这个判定函数，它必须对超差返回原因。
    _check('门禁：describeViolation 对超差/不等都必须报错', () {
      if (Quantize.describeViolation(367.25, 367.22222222222223) != null) throw '合法取整被误判';
      final overTolerance = Quantize.describeViolation(1.3, 1.0);
      if (overTolerance == null) throw '偏差 0.3 未被判超差';
      if (!overTolerance.contains('超过容差')) throw '超差原因文案不符：$overTolerance';
      // 偏差 0.125 仍在容差内，但 0.875 不是 1.0 的量化预期，必须单独判错。
      final mismatched = Quantize.describeViolation(0.875, 1.0);
      if (mismatched == null) throw '容差内但量化预期不等未被判错';
      if (!mismatched.contains('量化预期')) throw '不匹配原因文案不符：$mismatched';
    });

    await _concurrentReads();
  }

  /// 并发读：共享句柄若未串行化，「定位 + 读取」会交错，读到别的字的记录。
  Future<void> _concurrentReads() async {
    const count = 40;
    final record = _buildDistinct(count);
    final dir = _write(record, 'concurrent');
    PackReader? reader;
    try {
      reader = await PackReader.open(idxPath: '${dir.path}/glyphs.idx', packPath: '${dir.path}/glyphs.pack');
      final futures = <Future<void>>[];
      for (var round = 0; round < 5; round++) {
        for (var ordinal = 0; ordinal < count; ordinal++) {
          futures.add(reader.glyphAtOrdinal(ordinal).then((glyph) {
            final expectedX = ordinal * 10.0;
            final actual = glyph.strokes[0][0].coords[0];
            if (actual != expectedX) {
              throw '并发串位：ordinal $ordinal 读到 x=$actual，期望 $expectedX';
            }
                  // codepoint 来自 idx 条目而非记录内容，这条只交叉检查索引映射，不能证明没读错记录。
            if (glyph.codepoint != 0x4E00 + ordinal) throw '索引映射异常：codepoint ${glyph.codepoint}';
          }));
        }
      }
      await Future.wait(futures);
      _pass();
    } catch (error) {
      _fail('并发读 5×$count：$error');
    } finally {
      await reader?.close();
    }
  }

  void _check(String name, void Function() body) {
    try {
      body();
      _pass();
    } catch (error) {
      _fail('$name：$error');
    }
  }

  /// 打开 → 执行断言 → 必须无异常。
  Future<void> _expectOk(String name, _Record record, Future<void> Function(PackReader reader) body) async {
    final dir = _write(record, 'ok');
    PackReader? reader;
    try {
      reader = await PackReader.open(idxPath: '${dir.path}/glyphs.idx', packPath: '${dir.path}/glyphs.pack');
      await body(reader);
      _pass();
    } catch (error) {
      _fail('$name：$error');
    } finally {
      await reader?.close();
    }
  }

  /// 打开或取字时必须抛 [PackFormatException]，且消息含约定关键字。
  Future<void> _expectError(String name, _Record record, bool Function(String message) matches) async {
    final dir = _write(record, 'bad-${name.hashCode.toRadixString(16)}');
    PackReader? reader;
    try {
      reader = await PackReader.open(idxPath: '${dir.path}/glyphs.idx', packPath: '${dir.path}/glyphs.pack');
      final glyph = await reader.glyphAt(record.codepoints.first);
      _fail('$name：未抛出异常（读到 ${glyph?.strokeCount} 笔）');
    } on PackFormatException catch (error) {
      if (matches(error.message)) {
        _pass();
      } else {
        _fail('$name：异常消息不匹配 → ${error.message}');
      }
    } catch (error) {
      _fail('$name：抛了非 PackFormatException → $error');
    } finally {
      await reader?.close();
    }
  }

  Directory _write(_Record record, String name) {
    final dir = Directory('${tmp.path}/$name')..createSync(recursive: true);
    File('${dir.path}/glyphs.idx').writeAsBytesSync(record.idx);
    File('${dir.path}/glyphs.pack').writeAsBytesSync(record.pack);
    return dir;
  }

  _Record _variant(String name, Map<String, Uint8List> files) {
    final dir = Directory('${tmp.path}/v-$name')..createSync(recursive: true);
    files.forEach((file, bytes) => File('${dir.path}/$file').writeAsBytesSync(bytes));
    return _Record(idx: files['glyphs.idx']!, pack: files['glyphs.pack']!, codepoints: const [_sampleCodepoint], dir: dir);
  }

  /// 复制正常记录，改动解压后的字节（或截断/追加尾部）后重新压缩，并改成单条 idx。
  _Record _rewrite(_Record source, void Function(Uint8List bytes) mutate, {int append = 0, int truncate = 0}) {
    final decoded = ZLibDecoder(raw: true).convert(source.pack);
    final plain = Uint8List(decoded.length)..setAll(0, decoded);
    mutate(plain);
    var patched = plain;
    if (truncate > 0) patched = plain.sublist(0, plain.length - truncate);
    if (append > 0) patched = Uint8List.fromList([...patched, ...List<int>.filled(append, 0)]);
    final compressed = Uint8List.fromList(ZLibEncoder(raw: true, level: 9).convert(patched));
    return _Record(
      idx: _singleEntryIdx(_sampleCodepoint, 0, compressed.length),
      pack: compressed,
      codepoints: const [_sampleCodepoint],
      dir: null,
    );
  }
}

class _Record {
  _Record({required this.idx, required this.pack, required this.codepoints, this.dir});
  final Uint8List idx;
  final Uint8List pack;
  final List<int> codepoints;
  final Directory? dir;
}

/// 2 笔、2 段中线、三个升序码位，用于覆盖二分命中。
_Record _buildGood() {
  const codepoints = [0x6728, 0x6C34, 0x6C38]; // 木 水 永（按码位升序）
  final pack = BytesBuilder();
  final entries = <(int, int, int)>[];

  for (var i = 0; i < codepoints.length; i++) {
    final plain = _encodeGlyph(
      strokes: [
        [(GlyphOpcode.m, const [1.0, 2.0])],
        [(GlyphOpcode.l, const [3.0, 4.0]), (GlyphOpcode.z, const [])],
      ],
      medians: [
        [
          [1.0, 2.0],
        ],
        [
          [3.0, 4.0],
          [5.0, 6.0],
        ],
      ],
    );
    final compressed = ZLibEncoder(raw: true, level: 9).convert(plain);
    entries.add((codepoints[i], pack.length, compressed.length));
    pack.add(compressed);
  }

  final idx = Uint8List(10 + entries.length * 12);
  final data = idx.buffer.asByteData();
  idx.setRange(0, 4, ascii.encode('BIX2'));
  data.setUint16(4, 1, Endian.little);
  data.setUint32(6, entries.length, Endian.little);
  for (var i = 0; i < entries.length; i++) {
    final base = 10 + i * 12;
    data.setUint32(base, entries[i].$1, Endian.little);
    data.setUint32(base + 4, entries[i].$2, Endian.little);
    data.setUint32(base + 8, entries[i].$3, Endian.little);
  }
  return _Record(idx: idx, pack: pack.toBytes(), codepoints: codepoints);
}

/// 40 条内容互不相同的记录：第 i 条首笔 M 的 x = 10i，码位 0x4E00 + i。
_Record _buildDistinct(int count) {
  final pack = BytesBuilder();
  final entries = <(int, int, int)>[];
  final codepoints = <int>[];
  for (var i = 0; i < count; i++) {
    final plain = _encodeGlyph(
      strokes: [
        [(GlyphOpcode.m, [i * 10.0, i * 10.0])],
        [(GlyphOpcode.z, const [])],
      ],
      medians: [
        [
          [i * 10.0, i * 10.0],
        ],
        const <List<double>>[],
      ],
    );
    // medians 段数必须与笔画数一致（2 笔 → 2 段），第二段空点列。
    final compressed = ZLibEncoder(raw: true, level: 9).convert(plain);
    final codepoint = 0x4E00 + i;
    codepoints.add(codepoint);
    entries.add((codepoint, pack.length, compressed.length));
    pack.add(compressed);
  }

  final idx = Uint8List(10 + entries.length * 12);
  final data = idx.buffer.asByteData();
  idx.setRange(0, 4, ascii.encode('BIX2'));
  data.setUint16(4, 1, Endian.little);
  data.setUint32(6, entries.length, Endian.little);
  for (var i = 0; i < entries.length; i++) {
    final base = 10 + i * 12;
    data.setUint32(base, entries[i].$1, Endian.little);
    data.setUint32(base + 4, entries[i].$2, Endian.little);
    data.setUint32(base + 8, entries[i].$3, Endian.little);
  }
  return _Record(idx: idx, pack: pack.toBytes(), codepoints: codepoints);
}

Uint8List _singleEntryIdx(int codepoint, int offset, int length) {
  final idx = Uint8List(10 + 12);
  final data = idx.buffer.asByteData();
  idx.setRange(0, 4, ascii.encode('BIX2'));
  data.setUint16(4, 1, Endian.little);
  data.setUint32(6, 1, Endian.little);
  data.setUint32(10, codepoint, Endian.little);
  data.setUint32(14, offset, Endian.little);
  data.setUint32(18, length, Endian.little);
  return idx;
}

Uint8List _encodeGlyph({
  required List<List<(int, List<double>)>> strokes,
  required List<List<List<double>>> medians,
}) {
  final out = BytesBuilder();
  final header = Uint8List(4);
  final hv = header.buffer.asByteData();
  hv.setUint16(0, strokes.length, Endian.little);
  hv.setUint16(2, medians.length, Endian.little);
  out.add(header);

  for (final ops in strokes) {
    final count = Uint8List(2);
    count.buffer.asByteData().setUint16(0, ops.length, Endian.little);
    out.add(count);
    for (final (op, coords) in ops) {
      final buf = Uint8List(1 + coords.length * 2);
      final bd = buf.buffer.asByteData();
      buf[0] = op;
      for (var i = 0; i < coords.length; i++) {
        bd.setInt16(1 + i * 2, (coords[i] * 4).round(), Endian.little);
      }
      out.add(buf);
    }
  }
  for (final points in medians) {
    final count = Uint8List(2);
    count.buffer.asByteData().setUint16(0, points.length, Endian.little);
    out.add(count);
    final buf = Uint8List(points.length * 4);
    final bd = buf.buffer.asByteData();
    for (var i = 0; i < points.length; i++) {
      bd.setInt16(i * 4, (points[i][0] * 4).round(), Endian.little);
      bd.setInt16(i * 4 + 2, (points[i][1] * 4).round(), Endian.little);
    }
    out.add(buf);
  }
  return out.toBytes();
}
