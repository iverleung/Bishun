import fs from 'node:fs';
import path from 'node:path';
import { execFileSync } from 'node:child_process';

const root = path.resolve(import.meta.dirname, '../..');
const failures = [];
function walk(directory, visit) {
  if (!fs.existsSync(directory)) return;
  for (const entry of fs.readdirSync(directory, { withFileTypes: true })) {
    const file = path.join(directory, entry.name);
    if (entry.isDirectory()) walk(file, visit);
    else visit(file);
  }
}

walk(path.join(root, 'dist-app'), file => {
  if (/\.(mp3|m4a|wav|ogg|webm)$/i.test(file)) failures.push(`Plaintext app audio: ${path.relative(root, file)}`);
});
for (const relative of ['record/index.html', 'legacy/index.html']) {
  if (fs.existsSync(path.join(root, 'dist-app', relative))) failures.push(`Excluded app page: ${relative}`);
}
for (const relative of ['ios/App/App/NativeAudioKey.swift', 'android/app/src/main/java/net/icomes/bishun/NativeAudioKey.java']) {
  if (!fs.existsSync(path.join(root, relative))) failures.push(`Missing generated native key source: ${relative}`);
  try { execFileSync('git', ['check-ignore', '-q', relative], { cwd: root }); }
  catch { failures.push(`Generated key source is not ignored: ${relative}`); }
}
const readingCatalog = JSON.parse(fs.readFileSync(path.join(root, 'resources/reading-audio-v2-catalog.json'), 'utf8'));
const strokeCatalog = JSON.parse(fs.readFileSync(path.join(root, 'resources/stroke-audio-v2-catalog.json'), 'utf8'));
const ids = [...readingCatalog.items, ...strokeCatalog.items].map(item => item.id);
const expected = new Set(ids);
if (expected.size !== ids.length) failures.push('Duplicate catalog audio IDs');
const catalog = new Map([...readingCatalog.items, ...strokeCatalog.items].map(item => [item.id, item]));
for (const directory of ['ios/App/App/SecureAudio', 'android/app/src/main/assets/secure-audio']) {
  const absolute = path.join(root, directory);
  const actual = fs.existsSync(absolute) ? fs.readdirSync(absolute).filter(name => name.endsWith('.bin')) : [];
  if (actual.length !== ids.length) failures.push(`Encrypted resource count mismatch: ${directory} (${actual.length}/${ids.length})`);
  for (const name of actual) {
    if (!expected.has(name.slice(0, -4))) failures.push(`Unexpected encrypted resource: ${path.join(directory, name)}`);
  }
  for (const id of ids) {
    const file = path.join(absolute, `${id}.bin`);
    if (!fs.existsSync(file)) { failures.push(`Missing encrypted resource: ${file}`); continue; }
    const bytes = fs.statSync(file).size;
    if (bytes !== catalog.get(id).bytes + 28) failures.push(`Encrypted resource length mismatch: ${file}`);
  }
}
if (failures.length) {
  console.error(failures.join('\n'));
  process.exitCode = 1;
} else {
  console.log(`PASS: no plaintext app audio, no recorder page, ${ids.length} encrypted resources per platform match catalog lengths, key sources are ignored.`);
}
