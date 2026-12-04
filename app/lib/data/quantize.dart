/// 坐标定点化规则，与 `web/tools/app-pack/build-pack.mjs` 的 `encodeFixed` 必须逐位一致。
///
/// **tie 规则是「半数向 +∞」**（`floor(x + 0.5)`），不是 Dart `round()` 的「半数远离零」。
/// 两者只在负数半格上分歧：`(-1.5).round()` 得 −2，而这里得 −1。pack 由 Node 端编码，
/// Dart 端只做解码与预期比对；若这里用 `round()`，源值一旦出现 ±0.125 这类半格
/// （4v 恰为 ±0.5），比对就会误报一格偏差。
abstract final class Quantize {
  /// 1/4 源单位的定点倍数。
  static const int scale = 4;

  /// 最大可表示的源单位绝对值。
  static const int maxSource = 1200;

  /// 源坐标 → int16 编码值。
  static int encode(double value) => (value * scale + 0.5).floor();

  /// 源坐标 → 解码后的期望值。
  static double quantized(double value) => encode(value) / scale;

  /// 编码值 → 源单位坐标。
  static double decode(int encoded) => encoded / scale;

  /// 单个坐标允许的最大量化偏差（半步长）。
  static const double maxDeviation = 0.125;

  /// 解码值与源值的偏差是否在容差内（与「等于量化预期」是两条独立判定）。
  static bool withinTolerance(double actual, double source) => (actual - source).abs() <= maxDeviation;

  /// 判定一个解码坐标是否合格。合格返回 null，否则返回失败原因。
  ///
  /// 两条判定互相独立、都要执行：容差按原始源值算，量化相等按 round 后的预期算。
  /// 把两者写在同一个函数里，才能给「门禁真的会失败」写单点测试。
  static String? describeViolation(double actual, double source) {
    if (!withinTolerance(actual, source)) {
      return '偏差 ${(actual - source).abs()} 超过容差 $maxDeviation（源 $source，解码 $actual）';
    }
    final expected = quantized(source);
    if (actual != expected) {
      return '解码 $actual ≠ 量化预期 $expected';
    }
    return null;
  }
}
