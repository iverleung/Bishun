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

  PackReader? _reader;
  PackOpenResult? _opened;
  Object? _error;

  String _current = _samples.first;
  Glyph? _glyph;
  int _readMicros = 0;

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
      final opened = await store.open();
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
    try {
      glyph = await loadSampleGlyph(reader, character);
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
    });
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
          _row('取字耗时', '${(_readMicros / 1000).toStringAsFixed(3)} ms'),
        ],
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
