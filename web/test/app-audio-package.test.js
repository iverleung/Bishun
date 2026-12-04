import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { execFileSync } from 'node:child_process';
import { checkPackage } from '../tools/app-audio/check-package.mjs';
import { loadNativeAudioItems } from '../tools/app-audio/catalog.mjs';

const items = [
  { id: 'reading-aaaaaaaaaaaa', bytes: 3 },
  { id: 'stroke-bbbbbbbbbbbb', bytes: 4 },
];

function makeFixture(t) {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'bishun-package-test-'));
  t.after(() => fs.rmSync(root, { recursive: true, force: true }));
  fs.mkdirSync(path.join(root, 'data/resources'), { recursive: true });
  fs.writeFileSync(path.join(root, 'data/resources/reading-audio-v2-catalog.json'), JSON.stringify({ items: [items[0]] }));
  fs.writeFileSync(path.join(root, 'data/resources/stroke-audio-v2-catalog.json'), JSON.stringify({ items: [items[1]] }));
  return root;
}

function writeFile(root, relative, contents = Buffer.alloc(0)) {
  const file = path.join(root, relative);
  fs.mkdirSync(path.dirname(file), { recursive: true });
  fs.writeFileSync(file, contents);
}

function elf({ symbolTable = false } = {}) {
  const sectionCount = symbolTable ? 2 : 1;
  const bytes = Buffer.alloc(64 + sectionCount * 64);
  bytes.writeUInt32BE(0x7f454c46, 0);
  bytes[4] = 2;
  bytes[5] = 1;
  bytes[6] = 1;
  bytes.writeUInt16LE(3, 16);
  bytes.writeUInt16LE(183, 18);
  bytes.writeBigUInt64LE(64n, 40);
  bytes.writeUInt16LE(64, 52);
  bytes.writeUInt16LE(64, 58);
  bytes.writeUInt16LE(sectionCount, 60);
  if (symbolTable) bytes.writeUInt32LE(2, 64 + 64 + 4);
  return bytes;
}

function populateSecureAudio(root, relative) {
  for (const item of items) writeFile(root, path.join(relative, `${item.id}.bin`), Buffer.alloc(item.bytes + 28));
}

function makeArchive(root, name, populate) {
  const contents = path.join(root, `${name}-contents`);
  fs.mkdirSync(contents);
  populate(contents);
  const archive = path.join(root, name);
  execFileSync('zip', ['-q', '-r', archive, '.'], { cwd: contents, stdio: 'ignore' });
  return archive;
}

function validApk(root) {
  writeFile(root, 'assets/public/index.html', '<html lang="zh-CN"></html>');
  populateSecureAudio(root, 'assets/secure-audio');
  for (const abi of ['arm64-v8a', 'armeabi-v7a']) writeFile(root, `lib/${abi}/libnative_audio_key.so`, elf());
}

function validIpa(root) {
  writeFile(root, 'Payload/Bishun.app/public/index.html', '<html lang="zh-CN"></html>');
  populateSecureAudio(root, 'Payload/Bishun.app/SecureAudio');
}

test('app audio package gate accepts a complete synthetic APK', t => {
  const root = makeFixture(t);
  const archive = makeArchive(root, 'valid.apk', validApk);
  const result = checkPackage({ root, nativeRoot: root, dataRoot: path.join(root, 'data'), archivePath: archive, workspace: false });
  assert.deepEqual(result.failures, []);
  assert.equal(result.catalogCount, 2);
});

test('app audio package gate accepts a complete synthetic IPA', t => {
  const root = makeFixture(t);
  const archive = makeArchive(root, 'valid.ipa', validIpa);
  const result = checkPackage({ root, nativeRoot: root, dataRoot: path.join(root, 'data'), archivePath: archive, workspace: false });
  assert.deepEqual(result.failures, []);
});

test('APK gate fails closed for plaintext, excluded directories, bad resources, and native libraries', t => {
  const root = makeFixture(t);
  const archive = makeArchive(root, 'invalid.apk', contents => {
    validApk(contents);
    writeFile(contents, 'assets/public/audio/stale.txt', 'stale');
    writeFile(contents, 'assets/public/plain.mp3', 'not audio');
    writeFile(contents, 'assets/secure-audio/unexpected.bin', Buffer.alloc(1));
    fs.truncateSync(path.join(contents, 'assets/secure-audio', `${items[0].id}.bin`), 1);
    fs.rmSync(path.join(contents, 'lib/arm64-v8a/libnative_audio_key.so'));
    writeFile(contents, 'lib/armeabi-v7a/libnative_audio_key.so', elf({ symbolTable: true }));
  });
  const { failures } = checkPackage({ root, nativeRoot: root, dataRoot: path.join(root, 'data'), archivePath: archive, workspace: false });
  assert.ok(failures.some(message => message.includes('Excluded app directory') && message.includes('audio')));
  assert.ok(failures.some(message => message.includes('Plaintext app audio in archive') && message.includes('plain.mp3')));
  assert.ok(failures.some(message => message.includes('Encrypted resource count mismatch')));
  assert.ok(failures.some(message => message.includes('Unexpected encrypted resource')));
  assert.ok(failures.some(message => message.includes('Encrypted resource length mismatch')));
  assert.ok(failures.some(message => message.includes('arm64-v8a') && message.includes('Missing or unreadable')));
  assert.ok(failures.some(message => message.includes('armeabi-v7a') && message.includes('unstripped')));
});

test('archive gate fails closed for missing archives and unsupported formats', t => {
  const root = makeFixture(t);
  const missing = checkPackage({ root, nativeRoot: root, dataRoot: path.join(root, 'data'), archivePath: path.join(root, 'missing.apk'), workspace: false });
  assert.ok(missing.failures.some(message => message.includes('unextractable app archive')));
  const unsupported = checkPackage({ root, nativeRoot: root, dataRoot: path.join(root, 'data'), archivePath: path.join(root, 'bundle.zip'), workspace: false });
  assert.ok(unsupported.failures.some(message => message.includes('Unsupported app archive type')));
});

test('strict sync requires both native public trees and rejects stale content', t => {
  const root = makeFixture(t);
  const missing = checkPackage({ root, nativeRoot: root, dataRoot: path.join(root, 'data'), strictSync: true, workspace: true, generatedKeys: false });
  assert.ok(missing.failures.some(message => message.includes('Missing synchronized app public directory: ios/App/App/public')));
  assert.ok(missing.failures.some(message => message.includes('Missing synchronized app public directory: android/app/src/main/assets/public')));

  for (const directory of ['ios/App/App/public', 'android/app/src/main/assets/public', 'ios/App/App/SecureAudio', 'android/app/src/main/assets/secure-audio']) {
    fs.mkdirSync(path.join(root, directory), { recursive: true });
  }
  populateSecureAudio(root, 'ios/App/App/SecureAudio');
  populateSecureAudio(root, 'android/app/src/main/assets/secure-audio');
  writeFile(root, 'dist-app/record/index.html', 'stale');
  writeFile(root, 'ios/App/App/public/hanzi-writer-data/stale.json', '{}');
  writeFile(root, 'android/app/src/main/assets/public/stale.ogg', 'stale');
  const stale = checkPackage({ root, nativeRoot: root, dataRoot: path.join(root, 'data'), strictSync: true, workspace: true, generatedKeys: false });
  assert.ok(stale.failures.some(message => message.includes('Excluded app directory: dist-app/record')));
  assert.ok(stale.failures.some(message => message.includes('hanzi-writer-data')));
  assert.ok(stale.failures.some(message => message.includes('Plaintext app audio') && message.includes('stale.ogg')));
});

test('native audio inventory follows the compile-time reading switch', () => {
  const root = path.resolve(import.meta.dirname, '..');
  const off = loadNativeAudioItems(root, { readings: false });
  assert.ok(off.items.length > 0);
  assert.ok(off.items.every(item => item.id.startsWith('stroke-')));
  assert.equal(off.readings, false);
  const on = loadNativeAudioItems(root, { readings: true });
  assert.ok(on.items.some(item => item.id.startsWith('reading-')));
  assert.ok(on.items.length > off.items.length);
  assert.equal(on.readings, true);
});

test('package gate can compile readings out of the app and rejects stale reading ciphertext', t => {
  const root = makeFixture(t);
  for (const directory of ['ios/App/App/SecureAudio', 'android/app/src/main/assets/secure-audio']) {
    writeFile(root, path.join(directory, `${items[1].id}.bin`), Buffer.alloc(items[1].bytes + 28));
  }
  const result = checkPackage({ root, nativeRoot: root, dataRoot: path.join(root, 'data'), workspace: true, generatedKeys: false, readings: false });
  assert.deepEqual(result.failures, []);
  assert.equal(result.catalogCount, 1);
  assert.equal(result.readings, false);

  writeFile(root, 'ios/App/App/SecureAudio/reading-aaaaaaaaaaaa.bin', Buffer.alloc(items[0].bytes + 28));
  const stale = checkPackage({ root, nativeRoot: root, dataRoot: path.join(root, 'data'), workspace: true, generatedKeys: false, readings: false });
  assert.ok(stale.failures.some(message => message.includes('Unexpected encrypted resource')));
});
