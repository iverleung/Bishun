import 'dart:async';
import 'dart:io';
import 'dart:typed_data';

import 'glyph.dart';

/// pack 格式（v1，小端）的读取端。
///
/// - `glyphs.idx`：`'BIX2' | u16 version | u32 count | count × {u32 codepoint, u32 offset, u32 length}`
/// - `glyphs.pack`：每条记录独立 deflateRaw，解压后为
///   `u16 strokeCount | u16 medianCount | strokeCount × {u16 opCount, opCount × (u8 op, coords int16)}`
///   `| medianCount × {u16 pointCount, pointCount × (int16 x, int16 y)}`
///
/// 坐标以 1/4 源单位定点存储，读回时除 4 还原。
///
/// 索引按 docs/Flutter重写方案.md 2.4 的要求**原样常驻 ByteData**（约 115 KB），
/// 按码位二分查找，不解析成 `Map`——否则 9,574 个条目要多分配数千个对象，
/// 冷启动白付一次全量分配。
/// 一次取字的分段耗时（微秒），对应方案第 5 节验收⑤的四段。
///
/// - [seekMicros]：`setPosition` 定位
/// - [readMicros]：`read(length)` 把该记录读进内存；同一记录第二次读会命中
///   OS 页缓存，这一段的冷热差异就是「冷读 / 热读」的差值
/// - [inflateMicros]：`deflateRaw` 解压
/// - [decodeMicros]：反序列化成 [Glyph] 对象
///
/// 排队等待（[PackReader._serialized] 前置的调用）不计入任何一段，
/// 四段之和是该次读取真正占用的时间。
class GlyphReadTiming {
  const GlyphReadTiming({
    required this.seekMicros,
    required this.readMicros,
    required this.inflateMicros,
    required this.decodeMicros,
  });

  final int seekMicros;
  final int readMicros;
  final int inflateMicros;
  final int decodeMicros;

  int get totalMicros => seekMicros + readMicros + inflateMicros + decodeMicros;

  @override
  String toString() =>
      'seek=$seekMicrosµs read=$readMicrosµs inflate=$inflateMicrosµs decode=$decodeMicrosµs';
}

class PackReader {
  PackReader._(this._pack, this._idx, this._count, this._onTiming);

  static const String magic = 'BIX2';
  static const int supportedVersion = 1;
  static const int headerBytes = 10;
  static const int entryBytes = 12;

  final RandomAccessFile _pack;
  final ByteData _idx;
  final int _count;

  /// 分段计时回调。为 null 时不做任何额外计时，生产路径零开销。
  final void Function(GlyphReadTiming timing)? _onTiming;

  /// 串行化「定位 + 读取」的链尾。
  ///
  /// `setPosition` 与 `read` 是两个异步步骤，跨 await 期间另一个调用可能改掉文件位置
  /// （方案 2.4 已指出该非原子性）。共享句柄下必须串行：并发读会短读、deflate 失败，
  /// 甚至在字节恰好可解压时读到别的字。
  Future<void> _tail = Future<void>.value();

  int get glyphCount => _count;

  /// 打开 pack 与 idx。目录级错误（缺文件、magic 不符、版本不符）抛出 [PackFormatException]。
  ///
  /// [onTiming] 仅用于验收取证，传入后每次取字回传四段耗时。
  static Future<PackReader> open({
    required String idxPath,
    required String packPath,
    void Function(GlyphReadTiming timing)? onTiming,
  }) async {
    final idxBytes = await File(idxPath).readAsBytes();
    if (idxBytes.length < headerBytes) {
      throw const PackFormatException('idx 长度不足 10 字节，无法读取头部');
    }
    final idx = ByteData.sublistView(idxBytes);
    final magicText = String.fromCharCodes(idxBytes, 0, 4);
    if (magicText != magic) {
      throw PackFormatException('idx magic 不符：期望 $magic，实际 $magicText');
    }
    final version = idx.getUint16(4, Endian.little);
    if (version != supportedVersion) {
      throw PackFormatException('idx 版本 $version 不受支持（期望 $supportedVersion）');
    }
    final count = idx.getUint32(6, Endian.little);
    final expectedBytes = headerBytes + count * entryBytes;
    if (idxBytes.length != expectedBytes) {
      throw PackFormatException('idx 长度 ${idxBytes.length} 与条目数 $count 不符（期望 $expectedBytes）');
    }
    final pack = await File(packPath).open();
    return PackReader._(pack, idx, count, onTiming);
  }

  int _codepointAt(int i) => _idx.getUint32(headerBytes + i * entryBytes, Endian.little);

  /// 二分返回序号；未收录返回 -1。
  int ordinalOf(int codepoint) {
    var low = 0;
    var high = _count - 1;
    while (low <= high) {
      final mid = low + ((high - low) >> 1);
      final value = _codepointAt(mid);
      if (value == codepoint) return mid;
      if (value < codepoint) {
        low = mid + 1;
      } else {
        high = mid - 1;
      }
    }
    return -1;
  }

  bool contains(int codepoint) => ordinalOf(codepoint) >= 0;

  int codepointAtOrdinal(int ordinal) {
    if (ordinal < 0 || ordinal >= _count) {
      throw RangeError.range(ordinal, 0, _count - 1, 'ordinal');
    }
    return _codepointAt(ordinal);
  }

  /// 按码位取字。未收录返回 null；记录损坏抛出 [PackFormatException]。
  Future<Glyph?> glyphAt(int codepoint) async {
    final ordinal = ordinalOf(codepoint);
    if (ordinal < 0) return null;
    return glyphAtOrdinal(ordinal);
  }

  /// 按索引序号取字（顺序遍历用）。并发调用安全：内部排队执行。
  Future<Glyph> glyphAtOrdinal(int ordinal) {
    if (ordinal < 0 || ordinal >= _count) {
      throw RangeError.range(ordinal, 0, _count - 1, 'ordinal');
    }
    final base = headerBytes + ordinal * entryBytes;
    final codepoint = _idx.getUint32(base, Endian.little);
    final offset = _idx.getUint32(base + 4, Endian.little);
    final length = _idx.getUint32(base + 8, Endian.little);
    return _serialized(() async {
      // 只有传了回调才付计时的代价；生产路径不建 Stopwatch。
      final onTiming = _onTiming;
      final watch = onTiming == null ? null : (Stopwatch()..start());

      await _pack.setPosition(offset);
      final atSeek = watch?.elapsedMicroseconds;
      final raw = await _pack.read(length);
      final atRead = watch?.elapsedMicroseconds;

      if (raw.length != length) {
        throw PackFormatException('U+${codepoint.toRadixString(16)} 记录读到 ${raw.length} 字节，索引声明 $length');
      }
      final Uint8List plain;
      try {
        plain = Uint8List.fromList(ZLibDecoder(raw: true).convert(raw));
      } on FormatException catch (error) {
        throw PackFormatException('U+${codepoint.toRadixString(16)} deflate 解压失败：$error');
      }
      final atInflate = watch?.elapsedMicroseconds;

      final glyph = _decodeGlyph(codepoint, ByteData.sublistView(plain));

      if (onTiming != null) {
        onTiming(GlyphReadTiming(
          seekMicros: atSeek!,
          readMicros: atRead! - atSeek,
          inflateMicros: atInflate! - atRead,
          decodeMicros: watch!.elapsedMicroseconds - atInflate,
        ));
      }
      return glyph;
    });
  }

  /// 把一次「定位 + 读取」排到链尾，保证同一时刻只有一个调用在动文件位置。
  Future<T> _serialized<T>(Future<T> Function() action) {
    final completer = Completer<T>();
    _tail = _tail.then((_) async {
      try {
        completer.complete(await action());
      } catch (error, stack) {
        completer.completeError(error, stack);
      }
    });
    return completer.future;
  }

  static Glyph _decodeGlyph(int codepoint, ByteData data) {
    var offset = 0;
    final label = 'U+${codepoint.toRadixString(16)}';

    int readU16() {
      if (offset + 2 > data.lengthInBytes) {
        throw PackFormatException('$label 在偏移 $offset 处越界读 u16');
      }
      final value = data.getUint16(offset, Endian.little);
      offset += 2;
      return value;
    }

    double readCoord() {
      if (offset + 2 > data.lengthInBytes) {
        throw PackFormatException('$label 在偏移 $offset 处越界读坐标');
      }
      final value = data.getInt16(offset, Endian.little) / 4;
      offset += 2;
      return value;
    }

    final strokeCount = readU16();
    final medianCount = readU16();

    final strokes = <List<StrokeOp>>[];
    for (var s = 0; s < strokeCount; s++) {
      final opCount = readU16();
      final ops = <StrokeOp>[];
      for (var o = 0; o < opCount; o++) {
        if (offset + 1 > data.lengthInBytes) {
          throw PackFormatException('$label 在偏移 $offset 处越界读 opcode');
        }
        final op = data.getUint8(offset);
        offset += 1;
        if (op >= GlyphOpcode.arity.length) {
          throw PackFormatException('$label 未知 opcode $op');
        }
        final coords = List<double>.generate(GlyphOpcode.arity[op], (_) => readCoord(), growable: false);
        ops.add(StrokeOp(op, coords));
      }
      strokes.add(ops);
    }

    final medians = <List<List<double>>>[];
    for (var m = 0; m < medianCount; m++) {
      final pointCount = readU16();
      medians.add(List<List<double>>.generate(
        pointCount,
        (_) => <double>[readCoord(), readCoord()],
        growable: false,
      ));
    }

    if (offset != data.lengthInBytes) {
      throw PackFormatException('$label 解析消耗 $offset 字节，记录共 ${data.lengthInBytes} 字节');
    }
    return Glyph(codepoint: codepoint, strokes: strokes, medians: medians);
  }

  /// 关闭句柄。已在排队的读取会先跑完（或失败），不会与关闭竞争。
  Future<void> close() async {
    await _tail;
    await _pack.close();
  }
}

class PackFormatException implements Exception {
  const PackFormatException(this.message);
  final String message;

  @override
  String toString() => 'PackFormatException: $message';
}
