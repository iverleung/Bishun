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
let probeAvailable = true;
try { execFileSync('ffprobe', ['-version'], { stdio: 'pipe' }); }
catch { probeAvailable = false; failures.push('ffprobe is unavailable; encrypted resource validation cannot run'); }
for (const directory of ['ios/App/App/SecureAudio', 'android/app/src/main/assets/secure-audio']) {
  for (const id of ['mu', 'heng']) {
    const file = path.join(root, directory, `${id}.bin`);
    if (!fs.existsSync(file)) { failures.push(`Missing encrypted resource: ${file}`); continue; }
    try {
      const bytes = fs.readFileSync(file);
      if (bytes.length <= 28) failures.push(`Invalid encrypted resource length: ${file}`);
    } catch {
      failures.push(`Unreadable encrypted resource: ${file}`);
      continue;
    }
    if (!probeAvailable) continue;
    try {
      execFileSync('ffprobe', ['-v', 'error', '-show_format', file], { stdio: 'pipe' });
      failures.push(`Encrypted resource is directly decodable: ${file}`);
    } catch { /* Expected: nonce, authentication tag and ciphertext are not an MP3 container. */ }
  }
}
if (failures.length) {
  console.error(failures.join('\n'));
  process.exitCode = 1;
} else {
  console.log('PASS: no plaintext app audio, no recorder page, encrypted pilots are not directly decodable, key sources are ignored.');
}
