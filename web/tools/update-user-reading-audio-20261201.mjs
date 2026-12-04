import fs from 'node:fs/promises';
import path from 'node:path';
import { createHash } from 'node:crypto';
import { execFile } from 'node:child_process';
import { promisify } from 'node:util';

const run = promisify(execFile);
const root = path.resolve(import.meta.dirname, '..');
const oldDir = path.join(root, 'pinyin-record/bishun-pinyin-2026-11-18');
const newDir = path.join(root, 'pinyin-record/bishun-pinyin-2026-12-01');
const outputDir = path.join(root, 'public/audio/readings/v2');
const stagingDir = path.join(root, `tmp/reading-audio-import-20261201-${process.pid}`);
const sha256 = bytes => createHash('sha256').update(bytes).digest('hex');
const json = value => JSON.stringify(value, null, 2) + '\n';
const filters = 'silenceremove=start_periods=1:start_threshold=-55dB:start_silence=0.05,areverse,silenceremove=start_periods=1:start_threshold=-55dB:start_silence=0.05,areverse,loudnorm=I=-16:TP=-1.5:LRA=11';

async function audioStats(file) {
  const { stderr } = await run('ffmpeg', ['-hide_banner', '-nostats', '-i', file, '-af', 'volumedetect', '-f', 'null', '-'], { maxBuffer: 1024 * 1024 });
  const mean = Number(stderr.match(/mean_volume: ([^ ]+) dB/)?.[1]);
  const peak = Number(stderr.match(/max_volume: ([^ ]+) dB/)?.[1]);
  if (!Number.isFinite(mean) || !Number.isFinite(peak)) throw new Error(`无法分析音量：${file}`);
  return { meanDb: mean, peakDb: peak };
}

async function durationMs(file) {
  const { stdout } = await run('ffprobe', ['-v', 'error', '-show_entries', 'format=duration', '-of', 'json', file]);
  const duration = Number(JSON.parse(stdout).format.duration) * 1000;
  if (!Number.isFinite(duration) || duration < 100 || duration > 10000) throw new Error(`成品时长无效：${file}`);
  return Math.round(duration);
}

async function readExport(directory) {
  const manifestBytes = await fs.readFile(path.join(directory, 'manifest.json'));
  const manifest = JSON.parse(manifestBytes);
  const files = new Set((await fs.readdir(directory)).filter(name => name.endsWith('.m4a')).map(name => name.normalize('NFC')));
  const records = new Map();
  for (const record of manifest.recordings) {
    const reading = record.reading.normalize('NFC');
    const file = record.file.normalize('NFC');
    if (records.has(reading) || !files.has(file) || path.basename(file) !== file) throw new Error(`导出身份或文件无效：${reading}`);
    const sourceBytes = await fs.readFile(path.join(directory, file));
    records.set(reading, { ...record, reading, file, sourceSha256: sha256(sourceBytes) });
  }
  if (records.size !== 1485 || files.size !== 1485) throw new Error(`导出数量无效：${directory}`);
  return { manifestBytes, manifest, records };
}

const [oldExport, newExport, catalog, canonical, plan] = await Promise.all([
  readExport(oldDir),
  readExport(newDir),
  fs.readFile(path.join(root, '../data/resources/reading-audio-v2-catalog.json'), 'utf8').then(JSON.parse),
  fs.readFile(path.join(root, '../docs/拼音音节合成列表.json'), 'utf8').then(JSON.parse),
  fs.readFile(path.join(root, '../data/resources/reading-audio-plan.json'), 'utf8').then(JSON.parse),
]);
if (catalog.source.export !== 'pinyin-record/bishun-pinyin-2026-11-18' || catalog.items.length !== 1468 || catalog.excluded?.length !== 17) {
  throw new Error('当前 catalog 不是预期的 2026-11-18 基线，拒绝覆盖');
}
const positions = new Map(canonical.map((item, index) => [item.reading.normalize('NFC'), index + 1]));
const planned = new Map(plan.batches.flatMap(batch => Object.entries(batch.items).map(([reading, token]) => [reading.normalize('NFC'), { token, batch: batch.id }])));
const existing = new Map(catalog.items.map(item => [item.reading.normalize('NFC'), item]));
const excluded = new Map(catalog.excluded.map(item => [item.reading.normalize('NFC'), item]));
const changed = [];
for (const [reading, record] of newExport.records) {
  const before = oldExport.records.get(reading);
  if (!before || !positions.has(reading)) throw new Error(`读音集合发生变化：${reading}`);
  if (before.sourceSha256 !== record.sourceSha256) changed.push(record);
  const previous = existing.get(reading) || excluded.get(reading);
  if (!previous || previous.sourceSha256 !== before.sourceSha256) throw new Error(`基线来源哈希不匹配：${reading}`);
}
if (changed.length !== 117) throw new Error(`变更数量不是预期的 117：${changed.length}`);

await fs.mkdir(stagingDir, { recursive: false });
try {
  const replacements = new Map();
  let cursor = 0;
  async function worker() {
    while (cursor < changed.length) {
      const record = changed[cursor++];
      const sourcePath = path.join(newDir, record.file);
      const quality = await audioStats(sourcePath);
      if (quality.meanDb <= -55) throw new Error(`新录音仍接近静音，拒绝导入：${record.reading}`);
      const temporaryPath = path.join(stagingDir, `${String(positions.get(record.reading)).padStart(4, '0')}.mp3`);
      await run('ffmpeg', ['-v', 'error', '-i', sourcePath, '-af', filters, '-codec:a', 'libmp3lame', '-b:a', '48k', '-ar', '24000', '-ac', '1', temporaryPath]);
      const outputBytes = await fs.readFile(temporaryPath);
      const outputSha256 = sha256(outputBytes);
      const id = `reading-${createHash('sha256').update(`${record.reading}:${outputSha256}`).digest('hex').slice(0, 12)}`;
      const finalPath = path.join(stagingDir, `${id}.mp3`);
      await fs.rename(temporaryPath, finalPath);
      const previous = existing.get(record.reading);
      replacements.set(record.reading, {
        ...previous,
        ...(planned.get(record.reading) || {}),
        id,
        url: `/audio/readings/v2/${id}.mp3`,
        durationMs: await durationMs(finalPath),
        bytes: outputBytes.length,
        sha256: outputSha256,
        reviewStatus: 'pending-listening',
        sourceFile: record.file,
        sourceSha256: record.sourceSha256,
        sourceQuality: { meanDb: Math.round(quality.meanDb * 10) / 10, peakDb: Math.round(quality.peakDb * 10) / 10 },
        reading: record.reading,
      });
    }
  }
  await Promise.all(Array.from({ length: 4 }, worker));

  const items = canonical.filter(item => !catalog.unrecorded.some(entry => entry.reading.normalize('NFC') === item.reading.normalize('NFC')))
    .map(item => replacements.get(item.reading.normalize('NFC')) || existing.get(item.reading.normalize('NFC')))
    .filter(Boolean);
  const nextExcluded = catalog.excluded.filter(item => !replacements.has(item.reading.normalize('NFC')));
  if (items.length !== 1476 || nextExcluded.length !== 9 || replacements.size !== 117) throw new Error('更新后的覆盖数量不符合预期');
  const nextCatalog = {
    ...catalog,
    source: {
      ...catalog.source,
      export: 'pinyin-record/bishun-pinyin-2026-12-01',
      exportManifestSha256: sha256(newExport.manifestBytes),
      previousExport: catalog.source.export,
      changedReadings: 117,
    },
    items,
    excluded: nextExcluded,
  };
  const notice = `<!doctype html><html lang="zh-CN"><meta charset="utf-8"><title>拼音自录音来源</title><h1>拼音自录音 v2</h1><p>来源：用户在本站录音页制作的本地录音。原始导出清单 SHA-256：${nextCatalog.source.exportManifestSha256}</p><p>${nextCatalog.source.processing}</p><p>${items.length} 段成品均为 pending-listening；技术检查不等于发音或试听审核。另有 ${nextExcluded.length} 段接近静音，未发布。本次采用相对 2026-11-18 的 117 段变更。</p></html>`;
  await fs.writeFile(path.join(stagingDir, 'catalog.json'), json(nextCatalog));
  await fs.writeFile(path.join(stagingDir, 'SOURCE.html'), notice);

  for (const [reading, item] of replacements) {
    const target = path.join(outputDir, `${item.id}.mp3`);
    if (existing.get(reading)?.id === item.id) {
      if (sha256(await fs.readFile(target)) !== item.sha256) throw new Error(`同 ID 成品内容不一致：${reading}`);
    } else {
      await fs.copyFile(path.join(stagingDir, `${item.id}.mp3`), target, fs.constants.COPY_FILE_EXCL);
    }
  }
  await fs.writeFile(path.join(outputDir, 'manifest.json'), json(nextCatalog));
  await fs.writeFile(path.join(outputDir, 'SOURCE.html'), notice);
  await fs.writeFile(path.join(root, '../data/resources/reading-audio-v2-catalog.json'), json(nextCatalog));
  for (const record of changed) {
    const previous = existing.get(record.reading);
    if (previous && previous.id !== replacements.get(record.reading).id) await fs.unlink(path.join(outputDir, `${previous.id}.mp3`));
  }
  console.log(`Updated ${replacements.size} changed readings; published ${items.length}, excluded ${nextExcluded.length}, unrecorded ${catalog.unrecorded.length}.`);
} finally {
  await fs.rm(stagingDir, { recursive: true, force: true });
}
