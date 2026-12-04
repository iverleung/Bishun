import 'package:flutter/material.dart';

import 'ui/pack_probe_page.dart';

void main() {
  runApp(const BishunApp());
}

/// M1 阶段的骨架入口：只验证「pack 能装上、能取字」，笔画渲染在 M2。
class BishunApp extends StatelessWidget {
  const BishunApp({super.key});

  @override
  Widget build(BuildContext context) {
    return MaterialApp(
      title: '淇淇笔顺',
      theme: ThemeData(colorScheme: ColorScheme.fromSeed(seedColor: const Color(0xFF3F6F5B))),
      home: const PackProbePage(),
    );
  }
}
