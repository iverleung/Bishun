#!/usr/bin/env node
/**
 * 把 hanzi-writer-data 的单字 JSON 打成 glyphs.pack + glyphs.idx（格式 v1，见 docs/Flutter重写方案.md 2.3）。
 *
 * 用法：
 *   node tools/app-pack/build-pack.mjs                 # 读 web/public/characters/2.0.1，写 app/assets/pack
 *   node tools/app-pack/build-pack.mjs --glyphs-dir <dir> --out <dir> --refs-dir <dir> --report <file>
 *   node tools/app-pack/build-pack.mjs --quantize-only # 只输出量化报告，不写包
 *
 * 设计取舍：
 * - 坐标 1/4 源单位定点 int16（v_enc = round(4v)），|v_src| ≤ 1200 断言。
 * - 每条记录单独 deflateRaw；索引常驻内存，pack 按偏移随机读。
 * - 打包即做全量逐字段往返校验：解码值必须逐字段等于「量化后的预期」，任何一条不符即失败退出。
 */
import { createHash } from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import zlib from 'node:zlib';

const OPCODE = { Z: 0, M: 1, L: 2, Q: 3, C: 4 };
const OPCODE_NAME = ['Z', 'M', 'L', 'Q', 'C'];
/** 每种命令后的坐标数（Z 无坐标）。 */
const ARITY = { Z: 0, M: 2, L: 2, Q: 4, C: 6 };
const MAX_SOURCE = 1200;
const IDX_MAGIC = 'BIX2';
const IDX_VERSION = 1;

/** 非字形文件：两个许可/来源文件随包保留，另两个是仓库清单，不进包。 */
const LICENSE_FILES = ['ARPHICPL.TXT', 'SOURCE.txt'];
const SKIP_FILES = new Set(['manifest.json', 'checksums.json', ...LICENSE_FILES]);

function parseArgs(argv) {
  const args = { glyphsDir: null, out: null, refsDir: null, report: null, quantizeOnly: false };
  for (let i = 0; i < argv.length; i++) {
    const a = argv[i];
    if (a === '--glyphs-dir') args.glyphsDir = argv[++i];
    else if (a === '--out') args.out = argv[++i];
    else if (a === '--refs-dir') args.refsDir = argv[++i];
    else if (a === '--report') args.report = argv[++i];
    else if (a === '--quantize-only') args.quantizeOnly = true;
    else throw new Error(`未知参数：${a}`);
  }
  return args;
}

const here = path.dirname(new URL(import.meta.url).pathname); // web/tools/app-pack
const WEB = path.resolve(here, '../..'); // web/
const REPO = path.resolve(WEB, '..');
const args = parseArgs(process.argv.slice(2));
const GLYPHS_DIR = args.glyphsDir ? path.resolve(args.glyphsDir) : path.join(WEB, 'public/characters/2.0.1');
const OUT_DIR = args.out ? path.resolve(args.out) : path.join(REPO, 'app/assets/pack');
const REFS_DIR = args.refsDir ? path.resolve(args.refsDir) : path.join(REPO, 'data/refs');

const quantStats = {
  values: 0,
  exact: 0,
  rounded: [],
  maxDeviation: 0,
  strokeValues: 0,
  strokeMin: Infinity,
  strokeMax: -Infinity,
  medianValues: 0,
  medianMin: Infinity,
  medianMax: -Infinity,
  strokeNonInteger: 0,
  medianNonInteger: 0,
};

/**
 * 定点化取整，tie 规则显式定为「半数向 +∞」（等价 Math.round，即 floor(x + 0.5)）。
 *
 * 必须与 Dart 端一致：Dart 的 `round()` 是「半数远离零」，对 -0.5 给 -1，
 * 而这里给 0。两端若各用各的语义，源值出现 ±0.125 这类半格时编码与预期会差一格。
 * 详见 docs/tasks/T-0027 的 S1 记录。
 */
function encodeFixed(value) {
  return Math.floor(value * 4 + 0.5);
}

/** 把源坐标量化成 int16；超限或越界立即抛错，不静默截断。 */
function quantize(value, kind) {
  const enc = encodeFixed(value);
  if (Math.abs(value) > MAX_SOURCE) {
    throw new Error(`${kind} 坐标 ${value} 超出 |v| ≤ ${MAX_SOURCE} 断言`);
  }
  if (enc < -32768 || enc > 32767) throw new Error(`${kind} 坐标 ${value} 编码后 ${enc} 超出 int16`);
  quantStats.values++;
  if (kind === 'stroke') {
    quantStats.strokeValues++;
    quantStats.strokeMin = Math.min(quantStats.strokeMin, value);
    quantStats.strokeMax = Math.max(quantStats.strokeMax, value);
    if (!Number.isInteger(value)) quantStats.strokeNonInteger++;
  } else {
    quantStats.medianValues++;
    quantStats.medianMin = Math.min(quantStats.medianMin, value);
    quantStats.medianMax = Math.max(quantStats.medianMax, value);
    if (!Number.isInteger(value)) quantStats.medianNonInteger++;
  }
  const decoded = enc / 4;
  const deviation = Math.abs(value - decoded);
  if (deviation === 0) quantStats.exact++;
  else {
    if (deviation > quantStats.maxDeviation) quantStats.maxDeviation = deviation;
    if (deviation > 0.125) {
      throw new Error(`${kind} 坐标 ${value} 量化偏差 ${deviation} 超过半步长 0.125`);
    }
    quantStats.rounded.push({ kind, value, decoded, deviation });
  }
  return enc;
}

/** SVG 路径 → 命令序列 [{op, coords:[]}]。只接受 M/L/Q/C/Z，遇到其他命令直接失败。 */
function parseStroke(svg) {
  const tokens = svg.match(/[A-Za-z]|-?(?:\d+\.?\d*|\.\d+)/g) || [];
  const ops = [];
  let pending = [];
  let current = null;
  const flush = () => {
    if (!current) return;
    const arity = ARITY[current];
    if (pending.length !== arity) {
      throw new Error(`命令 ${current} 期望 ${arity} 个坐标，收到 ${pending.length}：${svg.slice(0, 60)}`);
    }
    ops.push({ op: OPCODE[current], coords: pending });
    pending = [];
  };
  let lastCommand = null;
  for (const token of tokens) {
    if (/[A-Za-z]/.test(token)) {
      const upper = token.toUpperCase();
      if (!(upper in OPCODE)) throw new Error(`不支持的命令 ${token}：${svg.slice(0, 60)}`);
      flush();
      current = upper;
      lastCommand = upper;
      if (upper === 'Z') {
        ops.push({ op: OPCODE.Z, coords: [] });
        current = null;
      }
    } else {
      if (!current) {
        // SVG 允许省略重复命令，但本数据集未出现；明确失败而不是猜。
        throw new Error(`坐标前没有命令（last=${lastCommand}）：${svg.slice(0, 60)}`);
      }
      pending.push(Number(token));
    }
  }
  flush();
  return ops;
}

/** 编码一条记录（未压缩）。 */
function encodeGlyph(glyph) {
  const strokes = glyph.strokes.map(parseStroke);
  const medians = glyph.medians;
  if (strokes.length !== medians.length) {
    throw new Error(`笔画数 ${strokes.length} 与 medians 段数 ${medians.length} 不一致`);
  }
  const chunks = [];
  const header = Buffer.alloc(4);
  header.writeUInt16LE(strokes.length, 0);
  header.writeUInt16LE(medians.length, 2);
  chunks.push(header);

  for (const ops of strokes) {
    const opHeader = Buffer.alloc(2);
    opHeader.writeUInt16LE(ops.length, 0);
    chunks.push(opHeader);
    for (const { op, coords } of ops) {
      const buf = Buffer.alloc(1 + coords.length * 2);
      buf.writeUInt8(op, 0);
      coords.forEach((v, i) => buf.writeInt16LE(quantize(v, 'stroke'), 1 + i * 2));
      chunks.push(buf);
    }
  }
  for (const points of medians) {
    const pointHeader = Buffer.alloc(2);
    pointHeader.writeUInt16LE(points.length, 0);
    chunks.push(pointHeader);
    const buf = Buffer.alloc(points.length * 4);
    points.forEach(([x, y], i) => {
      buf.writeInt16LE(quantize(x, 'median'), i * 4);
      buf.writeInt16LE(quantize(y, 'median'), i * 4 + 2);
    });
    chunks.push(buf);
  }
  return Buffer.concat(chunks);
}

/** 解码（用于打包期往返校验，与 Dart 端实现保持同一份格式定义）。 */
function decodeGlyph(buffer) {
  let offset = 0;
  const readU16 = () => {
    const v = buffer.readUInt16LE(offset);
    offset += 2;
    return v;
  };
  const strokeCount = readU16();
  const medianCount = readU16();
  const strokes = [];
  for (let s = 0; s < strokeCount; s++) {
    const opCount = readU16();
    const ops = [];
    for (let o = 0; o < opCount; o++) {
      const op = buffer.readUInt8(offset);
      offset += 1;
      const arity = ARITY[OPCODE_NAME[op]];
      const coords = [];
      for (let c = 0; c < arity; c++) {
        coords.push(buffer.readInt16LE(offset) / 4);
        offset += 2;
      }
      ops.push({ op: OPCODE_NAME[op], coords });
    }
    strokes.push(ops);
  }
  const medians = [];
  for (let m = 0; m < medianCount; m++) {
    const pointCount = readU16();
    const points = [];
    for (let p = 0; p < pointCount; p++) {
      points.push([buffer.readInt16LE(offset) / 4, buffer.readInt16LE(offset + 2) / 4]);
      offset += 4;
    }
    medians.push(points);
  }
  return { strokes, medians, consumed: offset };
}

/** 量化后的预期值：用于「解码值 vs 量化预期」的逐字段比较。 */
function expectedGlyph(glyph) {
  const strokes = glyph.strokes.map((svg) =>
    parseStroke(svg).map(({ op, coords }) => ({ op: OPCODE_NAME[op], coords: coords.map((v) => Math.round(v * 4) / 4) })),
  );
  const medians = glyph.medians.map((points) => points.map(([x, y]) => [Math.round(x * 4) / 4, Math.round(y * 4) / 4]));
  return { strokes, medians };
}

function assertDeepEqual(actual, expected, where) {
  if (actual.strokes.length !== expected.strokes.length) throw new Error(`${where}: 笔画数不符`);
  for (let s = 0; s < expected.strokes.length; s++) {
    const a = actual.strokes[s];
    const e = expected.strokes[s];
    if (a.length !== e.length) throw new Error(`${where}: 第 ${s} 笔 op 数 ${a.length} ≠ ${e.length}`);
    for (let o = 0; o < e.length; o++) {
      if (a[o].op !== e[o].op) throw new Error(`${where}: 第 ${s} 笔第 ${o} 个 opcode ${a[o].op} ≠ ${e[o].op}`);
      if (a[o].coords.length !== e[o].coords.length) throw new Error(`${where}: 坐标数不符`);
      for (let c = 0; c < e[o].coords.length; c++) {
        if (a[o].coords[c] !== e[o].coords[c]) {
          throw new Error(`${where}: 第 ${s} 笔第 ${o} op 第 ${c} 坐标 ${a[o].coords[c]} ≠ ${e[o].coords[c]}`);
        }
      }
    }
  }
  if (actual.medians.length !== expected.medians.length) throw new Error(`${where}: medians 段数不符`);
  for (let m = 0; m < expected.medians.length; m++) {
    const a = actual.medians[m];
    const e = expected.medians[m];
    if (a.length !== e.length) throw new Error(`${where}: 第 ${m} 段点数 ${a.length} ≠ ${e.length}`);
    for (let p = 0; p < e.length; p++) {
      if (a[p][0] !== e[p][0] || a[p][1] !== e[p][1]) {
        throw new Error(`${where}: 第 ${m} 段第 ${p} 点 (${a[p]}) ≠ (${e[p]})`);
      }
    }
  }
}

function main() {
  if (!fs.existsSync(GLYPHS_DIR)) throw new Error(`字形目录不存在：${GLYPHS_DIR}`);
  const files = fs.readdirSync(GLYPHS_DIR).filter((f) => f.endsWith('.json') && !SKIP_FILES.has(f));

  const entries = [];
  const packChunks = [];
  let packOffset = 0;
  const failures = [];

  for (const file of files.sort()) {
    const chars = [...path.basename(file, '.json')];
    if (chars.length !== 1) throw new Error(`文件名不是单个字符：${file}`);
    const codepoint = chars[0].codePointAt(0);
    const raw = JSON.parse(fs.readFileSync(path.join(GLYPHS_DIR, file), 'utf8'));
    let encoded;
    let compressed;
    try {
      encoded = encodeGlyph(raw);
      compressed = args.quantizeOnly ? null : zlib.deflateRawSync(encoded, { level: 9 });
      const decoded = decodeGlyph(args.quantizeOnly ? encoded : zlib.inflateRawSync(compressed));
      if (decoded.consumed !== encoded.length) {
        throw new Error(`解码消耗 ${decoded.consumed} 字节 ≠ 记录长度 ${encoded.length}`);
      }
      assertDeepEqual(decoded, expectedGlyph(raw), file);
    } catch (error) {
      failures.push(`${file}: ${error.message}`);
      continue;
    }
    if (!args.quantizeOnly) {
      entries.push({ codepoint, offset: packOffset, length: compressed.length });
      packChunks.push(compressed);
      packOffset += compressed.length;
    }
  }

  const report = {
    glyphs: files.length,
    encoded: entries.length,
    failures,
    packBytes: args.quantizeOnly ? 0 : packOffset,
    quantization: {
      values: quantStats.values,
      exactRatio: quantStats.values ? quantStats.exact / quantStats.values : 0,
      maxDeviation: quantStats.maxDeviation,
      rounded: quantStats.rounded,
      stroke: { values: quantStats.strokeValues, min: quantStats.strokeMin, max: quantStats.strokeMax, nonInteger: quantStats.strokeNonInteger },
      median: { values: quantStats.medianValues, min: quantStats.medianMin, max: quantStats.medianMax, nonInteger: quantStats.medianNonInteger },
    },
  };

  if (failures.length) {
    console.error(`✗ ${failures.length} 条记录失败：`);
    for (const f of failures.slice(0, 20)) console.error(`  ${f}`);
    if (failures.length > 20) console.error(`  … 另有 ${failures.length - 20} 条`);
    process.exit(1);
  }

  if (!args.quantizeOnly) {
    entries.sort((a, b) => a.codepoint - b.codepoint);
    fs.mkdirSync(OUT_DIR, { recursive: true });

    const idx = Buffer.alloc(10 + entries.length * 12);
    idx.write(IDX_MAGIC, 0, 'ascii');
    idx.writeUInt16LE(IDX_VERSION, 4);
    idx.writeUInt32LE(entries.length, 6);
    entries.forEach((entry, i) => {
      const base = 10 + i * 12;
      idx.writeUInt32LE(entry.codepoint, base);
      idx.writeUInt32LE(entry.offset, base + 4);
      idx.writeUInt32LE(entry.length, base + 8);
    });

    fs.writeFileSync(path.join(OUT_DIR, 'glyphs.pack'), Buffer.concat(packChunks));
    fs.writeFileSync(path.join(OUT_DIR, 'glyphs.idx'), idx);

    report.idxBytes = idx.length;
    report.packSha256 = sha256(path.join(OUT_DIR, 'glyphs.pack'));
    report.idxSha256 = sha256(path.join(OUT_DIR, 'glyphs.idx'));

    // 校验和与版本标记的承载文件：App 首启复制到沙盒后据此校验，不依赖 mtime。
    const meta = {
      format: 'BIX2',
      version: IDX_VERSION,
      count: entries.length,
      pack: { bytes: report.packBytes, sha256: report.packSha256 },
      idx: { bytes: report.idxBytes, sha256: report.idxSha256 },
      licenses: ['ARPHICPL.TXT', 'SOURCE.txt'],
      quantization: {
        coordinates: report.quantization.values,
        maxDeviation: report.quantization.maxDeviation,
        roundedCount: report.quantization.rounded.length,
      },
    };
    fs.writeFileSync(path.join(OUT_DIR, 'pack-meta.json'), `${JSON.stringify(meta, null, 2)}\n`);

    const copied = [];
    for (const license of LICENSE_FILES) {
      const primary = path.join(GLYPHS_DIR, license);
      const fallback = path.join(REFS_DIR, license);
      const source = fs.existsSync(primary) ? primary : fs.existsSync(fallback) ? fallback : null;
      if (!source) {
        throw new Error(`许可文件缺失：${primary} 与 ${fallback} 都不存在`);
      }
      fs.copyFileSync(source, path.join(OUT_DIR, license));
      copied.push({ file: license, from: path.relative(REPO, source) });
    }
    report.licenses = copied;
  }

  const json = JSON.stringify(report, null, 2);
  if (args.report) {
    fs.mkdirSync(path.dirname(path.resolve(args.report)), { recursive: true });
    fs.writeFileSync(path.resolve(args.report), `${json}\n`);
  }
  console.log(
    args.quantizeOnly
      ? `✓ 量化报告：${report.glyphs} 字 / ${report.quantization.values} 个坐标`
      : `✓ ${report.encoded} 字 → pack ${(report.packBytes / 1048576).toFixed(2)} MiB、idx ${(report.idxBytes / 1024).toFixed(1)} KiB`,
  );
  if (!args.quantizeOnly) {
    // 验收口径按 MiB/KiB 记（方案第 5 节写的是「10.6 MB / 120 KB」，此处与任务卡一并写明）。
    const PACK_LIMIT_MIB = 10.6;
    const IDX_LIMIT_KIB = 120;
    if (report.packBytes > PACK_LIMIT_MIB * 1048576) {
      throw new Error(`pack ${report.packBytes} 字节超过 ${PACK_LIMIT_MIB} MiB 上限`);
    }
    if (report.idxBytes > IDX_LIMIT_KIB * 1024) {
      throw new Error(`idx ${report.idxBytes} 字节超过 ${IDX_LIMIT_KIB} KiB 上限`);
    }
  }
  console.error(`  坐标：${report.quantization.values} 个，精确 ${(report.quantization.exactRatio * 100).toFixed(4)}%，最大偏差 ${report.quantization.maxDeviation}`);
  if (args.report) console.error(`  报告：${path.resolve(args.report)}`);
}

function sha256(file) {
  return createHash('sha256').update(fs.readFileSync(file)).digest('hex');
}

main();
