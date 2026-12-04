/// 一个 SVG 路径命令。`op` 取值见 [GlyphOpcode]。
class StrokeOp {
  const StrokeOp(this.op, this.coords);

  final int op;
  final List<double> coords;

  @override
  String toString() => '${GlyphOpcode.name(op)} $coords';
}

/// 与 `web/tools/app-pack/build-pack.mjs` 的 opcode 表一一对应。
abstract final class GlyphOpcode {
  static const int z = 0;
  static const int m = 1;
  static const int l = 2;
  static const int q = 3;
  static const int c = 4;

  /// 每种命令的坐标数。
  static const List<int> arity = [0, 2, 2, 4, 6];

  static String name(int op) => const ['Z', 'M', 'L', 'Q', 'C'][op];
}

/// 单字字形：每笔一个命令序列，外加中线点列。
class Glyph {
  const Glyph({required this.codepoint, required this.strokes, required this.medians});

  final int codepoint;

  /// `strokes[i]` 是第 i 笔的命令序列。
  final List<List<StrokeOp>> strokes;

  /// `medians[i]` 是第 i 笔的中线点列（坐标已还原为源单位）。
  final List<List<List<double>>> medians;

  int get strokeCount => strokes.length;
}
