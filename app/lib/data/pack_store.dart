import 'dart:convert';
import 'dart:io';

import 'package:crypto/crypto.dart';
import 'package:flutter/services.dart' show rootBundle;
import 'package:path_provider/path_provider.dart';

import 'glyph.dart';
import 'pack_reader.dart';

/// `assets/pack/pack-meta.json` 的 Dart 镜像，字段与
/// `web/tools/app-pack/build-pack.mjs` 的输出一一对应。
class PackMeta {
  const PackMeta({
    required this.format,
    required this.version,
    required this.count,
    required this.packBytes,
    required this.packSha256,
    required this.idxBytes,
    required this.idxSha256,
  });

  final String format;
  final int version;
  final int count;
  final int packBytes;
  final String packSha256;
  final int idxBytes;
  final String idxSha256;

  factory PackMeta.fromJson(Map<String, dynamic> json) {
    final pack = json['pack'] as Map<String, dynamic>;
    final idx = json['idx'] as Map<String, dynamic>;
    return PackMeta(
      format: json['format'] as String,
      version: (json['version'] as num).toInt(),
      count: (json['count'] as num).toInt(),
      packBytes: (pack['bytes'] as num).toInt(),
      packSha256: pack['sha256'] as String,
      idxBytes: (idx['bytes'] as num).toInt(),
      idxSha256: idx['sha256'] as String,
    );
  }
}

/// 首启把 `assets/pack/` 复制到沙盒，之后随机读沙盒文件。
///
/// 为什么不在 assets 上直接读：assets 只能整体 `load`，10.4 MB 会一次性
/// 进内存；且 `rootBundle` 不给随机访问。复制一次（方案 2.4 记 ≈200 ms，E3）
/// 换来常驻内存只有 115 KB 的索引。
class PackStore {
  PackStore({required this.directory});

  static const String assetDir = 'assets/pack';
  static const String _markerName = 'pack.ok';

  /// 沙盒内的目录（`Documents/pack`）。
  final Directory directory;

  File get _packFile => File('${directory.path}/glyphs.pack');
  File get _idxFile => File('${directory.path}/glyphs.idx');
  File get _markerFile => File('${directory.path}/$_markerName');

  /// 打开 pack；首次或校验不通过时从 assets 复制。
  ///
  /// 返回读取器与被复制/校验的结果，供启动页展示。
  /// [onTiming] 透传给 [PackReader.open]，仅用于验收取证。
  Future<PackOpenResult> open({void Function(GlyphReadTiming timing)? onTiming}) async {
    final watch = Stopwatch()..start();
    final meta = await _loadMeta();
    await directory.create(recursive: true);

    var copied = false;
    if (!await _isInstalled(meta)) {
      await _install(meta);
      copied = true;
    }
    final installMs = watch.elapsedMilliseconds;

    final readWatch = Stopwatch()..start();
    final reader = await PackReader.open(
      idxPath: _idxFile.path,
      packPath: _packFile.path,
      onTiming: onTiming,
    );
    final openMs = readWatch.elapsedMilliseconds;

    return PackOpenResult(reader: reader, meta: meta, copied: copied, installMs: installMs, openMs: openMs);
  }

  Future<PackMeta> _loadMeta() async {
    final raw = await rootBundle.loadString('$assetDir/pack-meta.json');
    return PackMeta.fromJson(jsonDecode(raw) as Map<String, dynamic>);
  }

  /// 已安装判定：标记文件内容与当前 meta 完全一致，且两个文件字节数相符。
  ///
  /// 只看 mtime 不可靠（App 更新会重写 assets 但沙盒 mtime 不变）。
  ///
  /// **安全边界**：marker 只证明「上次安装成功且校验通过」，不证明「此刻沙盒内容
  /// 与 assets 逐字节一致」。因此这里不重算 10.4 MiB sha256——每次冷启动重算会把
  /// 方案 2.4「首启校验后直接随机读」的性能取舍抵掉。若将来开启 Documents 文件共享、
  /// 把目录移到外部存储，或需要防篡改/云备份恢复校验，此处必须改为重算哈希
  /// （或读取失败即触发重装）。
  Future<bool> _isInstalled(PackMeta meta) async {
    if (!await _markerFile.exists() || !await _packFile.exists() || !await _idxFile.exists()) {
      return false;
    }
    try {
      final marker = jsonDecode(await _markerFile.readAsString()) as Map<String, dynamic>;
      if (marker['packSha256'] != meta.packSha256 || marker['idxSha256'] != meta.idxSha256) {
        return false;
      }
    } on FormatException {
      return false;
    }
    return await _packFile.length() == meta.packBytes && await _idxFile.length() == meta.idxBytes;
  }

  Future<void> _install(PackMeta meta) async {
    final packBytes = await rootBundle.load('$assetDir/glyphs.pack');
    final idxBytes = await rootBundle.load('$assetDir/glyphs.idx');
    if (packBytes.lengthInBytes != meta.packBytes) {
      throw PackInstallException('assets 内 pack ${packBytes.lengthInBytes} 字节 ≠ meta ${meta.packBytes}');
    }
    if (idxBytes.lengthInBytes != meta.idxBytes) {
      throw PackInstallException('assets 内 idx ${idxBytes.lengthInBytes} 字节 ≠ meta ${meta.idxBytes}');
    }

    // 先写临时文件再改名：中途被杀不会留下半个 pack 却被下轮当成已安装。
    // 必须按 offset/length 取视图——ByteData 的 buffer 可能比数据本身长。
    await _writeAndRename(_packFile, packBytes.buffer.asUint8List(packBytes.offsetInBytes, packBytes.lengthInBytes));
    await _writeAndRename(_idxFile, idxBytes.buffer.asUint8List(idxBytes.offsetInBytes, idxBytes.lengthInBytes));

    final writtenPack = await _packFile.readAsBytes();
    final writtenIdx = await _idxFile.readAsBytes();
    final packDigest = sha256.convert(writtenPack).toString();
    final idxDigest = sha256.convert(writtenIdx).toString();
    if (packDigest != meta.packSha256) {
      throw PackInstallException('pack sha256 不符：$packDigest ≠ ${meta.packSha256}');
    }
    if (idxDigest != meta.idxSha256) {
      throw PackInstallException('idx sha256 不符：$idxDigest ≠ ${meta.idxSha256}');
    }

    await _markerFile.writeAsString(jsonEncode({
      'packSha256': packDigest,
      'idxSha256': idxDigest,
      'count': meta.count,
      'version': meta.version,
      'installedAt': DateTime.now().toUtc().toIso8601String(),
    }));
  }

  static Future<void> _writeAndRename(File target, List<int> bytes) async {
    final temp = File('${target.path}.tmp');
    await temp.writeAsBytes(bytes, flush: true);
    await temp.rename(target.path);
  }

  /// 便捷入口：沙盒默认目录为 `Documents/pack`。
  static Future<PackStore> forDocuments() async {
    final documents = await getApplicationDocumentsDirectory();
    return PackStore(directory: Directory('${documents.path}/pack'));
  }
}

class PackOpenResult {
  const PackOpenResult({
    required this.reader,
    required this.meta,
    required this.copied,
    required this.installMs,
    required this.openMs,
  });

  final PackReader reader;
  final PackMeta meta;
  final bool copied;
  final int installMs;
  final int openMs;
}

class PackInstallException implements Exception {
  const PackInstallException(this.message);
  final String message;

  @override
  String toString() => 'PackInstallException: $message';
}

/// 便于启动页直接取一个字做自检。
Future<Glyph?> loadSampleGlyph(PackReader reader, String character) async {
  final runes = character.runes.toList();
  if (runes.length != 1) {
    throw ArgumentError('loadSampleGlyph 只接受单个字符：$character');
  }
  return reader.glyphAt(runes.first);
}
