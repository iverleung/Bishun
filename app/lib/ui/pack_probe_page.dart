import 'dart:async';

import 'package:flutter/material.dart';

import '../data/glyph.dart';
import '../data/pack_reader.dart';
import '../data/pack_store.dart';

/// M1 的骨架自检页：证明「首启装包 → 按码位取字」这条链路在真实 App 内成立。
///
/// 笔画渲染属 M2，这里只显示从 pack 里解出来的结构与计时。
class PackProbePage extends StatefulWidget {
  const PackProbePage({super.key});

  @override
  State<PackProbePage> createState() => _PackProbePageState();
}

class _PackProbePageState extends State<PackProbePage> {
  static const List<String> _samples = ['永', '斃', '瀉', '鬱', '赢'];

  /// 热读采样次数。4 次取中位数，偶数个样本取中间两个的均值。
  static const int _warmSamples = 4;

  PackReader? _reader;
  PackOpenResult? _opened;
  Object? _error;

  String _current = _samples.first;
  Glyph? _glyph;
  int _readMicros = 0;

  /// 分段计时的出口。每次取字前换成一个新列表，读完立刻取走，
  /// 避免连续点击时两次读取的计时混在一起。
  List<GlyphReadTiming>? _timingSink;
  GlyphReadTiming? _firstTiming;
  GlyphReadTiming? _secondTiming;

  /// 选字请求代次。连续点几个字时，先发起的请求可能后返回；
  /// 只有代次仍是自己时才允许写状态，否则会让界面回退到旧字。
  int _selectToken = 0;

  @override
  void initState() {
    super.initState();
    _boot();
  }

  @override
  void dispose() {
    _selectToken++; // 让在途响应全部失效
    unawaited(_reader?.close());
    super.dispose();
  }

  Future<void> _boot() async {
    try {
      final store = await PackStore.forDocuments();
      final opened = await store.open(onTiming: (timing) => _timingSink?.add(timing));
      if (!mounted) {
        await opened.reader.close();
        return;
      }
      setState(() {
        _reader = opened.reader;
        _opened = opened;
      });
      await _select(_current);
    } catch (error) {
      if (mounted) setState(() => _error = error);
    }
  }

  Future<void> _select(String character) async {
    final reader = _reader;
    if (reader == null) return;
    final token = ++_selectToken;
    final watch = Stopwatch()..start();
    final Glyph? glyph;
    GlyphReadTiming? cold;
    GlyphReadTiming? warm;
    try {
      // 第一次是冷读：该记录在本次进程内首次触及。
      glyph = await _readTimed(reader, character, (timing) => cold = timing);
      if (token != _selectToken) return;
      // 之后连读若干次取中位数作热读。单次采样会被 GC 与调度抖动污染——
      // MI8 上曾出现一次 setPosition 的 await 恢复被推迟 452 ms 的离群，
      // 若照单次数字上报，就会把「定位」误记成几百毫秒。
      final samples = <GlyphReadTiming>[];
      for (var i = 0; i < _warmSamples; i++) {
        await _readTimed(reader, character, samples.add);
        if (token != _selectToken) return;
      }
      if (samples.isNotEmpty) warm = _medianOf(samples);
    } on PackFormatException catch (error) {
      if (!mounted || token != _selectToken) return;
      setState(() => _error = error);
      return;
    }
    final micros = watch.elapsedMicroseconds;
    if (!mounted || token != _selectToken) return; // 过期响应丢弃
    setState(() {
      _current = character;
      _glyph = glyph;
      _readMicros = micros;
      _firstTiming = cold;
      _secondTiming = warm;
    });
  }

  /// 逐段取中位数。偶数个样本时取中间两个的均值（四舍五入）。
  static GlyphReadTiming _medianOf(List<GlyphReadTiming> samples) {
    int median(List<int> values) {
      final sorted = [...values]..sort();
      final mid = sorted.length ~/ 2;
      if (sorted.length.isOdd) return sorted[mid];
      return ((sorted[mid - 1] + sorted[mid]) / 2).round();
    }

    return GlyphReadTiming(
      seekMicros: median([for (final s in samples) s.seekMicros]),
      readMicros: median([for (final s in samples) s.readMicros]),
      inflateMicros: median([for (final s in samples) s.inflateMicros]),
      decodeMicros: median([for (final s in samples) s.decodeMicros]),
    );
  }

  /// 读一次并把这次的分段计时交给 [capture]；未收录时不产生计时。
  Future<Glyph?> _readTimed(
    PackReader reader,
    String character,
    void Function(GlyphReadTiming timing) capture,
  ) async {
    final sink = <GlyphReadTiming>[];
    _timingSink = sink;
    try {
      final glyph = await loadSampleGlyph(reader, character);
      if (sink.isNotEmpty) capture(sink.first);
      return glyph;
    } finally {
      _timingSink = null;
    }
  }

  @override
  Widget build(BuildContext context) {
    return Scaffold(
      appBar: AppBar(title: const Text('字形包自检')),
      body: SafeArea(child: _buildBody(context)),
    );
  }

  Widget _buildBody(BuildContext context) {
    if (_error != null) {
      return Center(
        child: Padding(
          padding: const EdgeInsets.all(24),
          child: Text('加载失败：$_error', style: const TextStyle(color: Colors.red)),
        ),
      );
    }
    final opened = _opened;
    if (opened == null) {
      return const Center(child: CircularProgressIndicator());
    }

    final meta = opened.meta;
    final glyph = _glyph;
    return ListView(
      padding: const EdgeInsets.all(20),
      children: [
        _row('收录字数', '${meta.count}'),
        _row('pack', '${(meta.packBytes / 1048576).toStringAsFixed(2)} MB'),
        _row('idx', '${(meta.idxBytes / 1024).toStringAsFixed(1)} KB'),
        _row('首启', opened.copied ? '已复制并校验（${opened.installMs} ms）' : '复用沙盒现成（${opened.installMs} ms）'),
        _row('打开索引', '${opened.openMs} ms'),
        const Divider(height: 32),
        Wrap(
          spacing: 8,
          children: [
            for (final sample in _samples)
              ChoiceChip(
                label: Text(sample),
                selected: sample == _current,
                onSelected: (_) => _select(sample),
              ),
          ],
        ),
        const SizedBox(height: 16),
        if (glyph == null)
          const Text('该字未收录')
        else ...[
          _row('字', _current),
          _row('笔画数', '${glyph.strokeCount}'),
          _row('命令总数', '${glyph.strokes.fold<int>(0, (sum, ops) => sum + ops.length)}'),
          _row('中线点数', '${glyph.medians.fold<int>(0, (sum, points) => sum + points.length)}'),
          _row('取字耗时', '${(_readMicros / 1000).toStringAsFixed(3)} ms（冷读 1 次 + 热读 $_warmSamples 次）'),
          const SizedBox(height: 6),
          _timingTable(_firstTiming, _secondTiming),
        ],
      ],
    );
  }

  /// 验收⑤的四段耗时：定位 / 读文件 / 解压 / 构造。
  ///
  /// 左列是冷读（本次进程内第一次触及该记录），右列是热读的逐段中位数。
  /// 「读文件」两列的差就是冷读与热读的差。
  Widget _timingTable(GlyphReadTiming? first, GlyphReadTiming? second) {
    Widget cell(String text, {double width = 84, bool head = false}) {
      return SizedBox(
        width: width,
        child: Text(
          text,
          style: head
              ? const TextStyle(color: Color(0xFF6B7280), fontWeight: FontWeight.w600)
              : null,
        ),
      );
    }

    String micros(int? value) => value == null ? '—' : '$value';

    Widget line(String label, int? a, int? b, {bool head = false}) {
      return Padding(
        padding: const EdgeInsets.symmetric(vertical: 3),
        child: Row(
          children: [
            cell(label, width: 116, head: head),
            cell(head ? '冷读' : micros(a), head: head),
            cell(head ? '热读中位' : micros(b), head: head, width: 96),
          ],
        ),
      );
    }

    return Column(
      crossAxisAlignment: CrossAxisAlignment.start,
      children: [
        line('分段（µs）', null, null, head: true),
        line('定位', first?.seekMicros, second?.seekMicros),
        line('读文件', first?.readMicros, second?.readMicros),
        line('解压', first?.inflateMicros, second?.inflateMicros),
        line('构造', first?.decodeMicros, second?.decodeMicros),
      ],
    );
  }

  Widget _row(String label, String value) {
    return Padding(
      padding: const EdgeInsets.symmetric(vertical: 4),
      child: Row(
        crossAxisAlignment: CrossAxisAlignment.start,
        children: [
          SizedBox(width: 96, child: Text(label, style: const TextStyle(color: Color(0xFF6B7280)))),
          Expanded(child: Text(value)),
        ],
      ),
    );
  }
}
