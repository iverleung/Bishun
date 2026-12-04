import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { execFileSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { WEB, ROOT, CAPACITOR } from '../paths.mjs';

const projectRoot = WEB;
const excludedDirectories = new Set(['audio', 'hanzi-writer-data', 'record', 'legacy']);
const generatedKeySources = [
  'capacitor/ios/App/App/NativeAudioKey.swift',
  'capacitor/android/app/src/main/cpp/native_audio_key_material.cpp',
];
const expectedAbis = ['arm64-v8a', 'armeabi-v7a'];

function portablePath(file) {
  return file.split(path.sep).join('/');
}

function walk(directory, visit, failures, label = directory) {
  let entries;
  try {
    entries = fs.readdirSync(directory, { withFileTypes: true });
  } catch {
    failures.push(`Unreadable app directory: ${label}`);
    return;
  }
  for (const entry of entries) {
    const file = path.join(directory, entry.name);
    const relative = portablePath(path.join(label, entry.name));
    if (excludedDirectories.has(entry.name)) {
      failures.push(`Excluded app directory: ${relative}`);
      continue;
    }
    if (entry.isSymbolicLink()) {
      failures.push(`Symbolic link is not allowed in app package: ${relative}`);
    } else if (entry.isDirectory()) {
      walk(file, visit, failures, relative);
    } else if (entry.isFile()) {
      visit(file, relative);
    } else {
      failures.push(`Unsupported app package entry: ${relative}`);
    }
  }
}

function inspectPublicTree(root, relative, required, failures) {
  const absolute = path.join(root, relative);
  if (!fs.existsSync(absolute)) {
    if (required) failures.push(`Missing synchronized app public directory: ${relative}`);
    return;
  }
  let stat;
  try {
    stat = fs.lstatSync(absolute);
  } catch {
    failures.push(`Unreadable app public directory: ${relative}`);
    return;
  }
  if (!stat.isDirectory() || stat.isSymbolicLink()) {
    failures.push(`Invalid app public directory: ${relative}`);
    return;
  }
  walk(absolute, (file, name) => {
    if (/\.(mp3|m4a|wav|ogg|webm)$/i.test(name)) failures.push(`Plaintext app audio: ${name}`);
  }, failures, relative);
}

function loadCatalog(dataRoot, failures, { readings = true } = {}) {
  try {
    const reading = JSON.parse(fs.readFileSync(path.join(dataRoot, 'resources/reading-audio-v2-catalog.json'), 'utf8'));
    const stroke = JSON.parse(fs.readFileSync(path.join(dataRoot, 'resources/stroke-audio-v2-catalog.json'), 'utf8'));
    const items = [...(readings ? reading.items : []), ...stroke.items];
    const catalog = new Map(items.map(item => [item.id, item]));
    if (catalog.size !== items.length) failures.push('Duplicate catalog audio IDs');
    return catalog;
  } catch {
    failures.push('Unable to read native audio catalogs');
    return new Map();
  }
}

function checkEncryptedResources(directory, catalog, failures, label) {
  let entries;
  try {
    entries = fs.readdirSync(directory, { withFileTypes: true });
  } catch {
    failures.push(`Missing or unreadable encrypted resource directory: ${label}`);
    return;
  }
  const actual = entries.filter(entry => entry.isFile() && entry.name.endsWith('.bin')).map(entry => entry.name);
  if (actual.length !== catalog.size) failures.push(`Encrypted resource count mismatch: ${label} (${actual.length}/${catalog.size})`);
  for (const name of actual) {
    if (!catalog.has(name.slice(0, -4))) failures.push(`Unexpected encrypted resource: ${portablePath(path.join(label, name))}`);
  }
  for (const [id, item] of catalog) {
    const file = path.join(directory, `${id}.bin`);
    try {
      const stat = fs.statSync(file);
      if (!stat.isFile() || stat.size !== item.bytes + 28) failures.push(`Encrypted resource length mismatch: ${portablePath(path.join(label, `${id}.bin`))}`);
    } catch {
      failures.push(`Missing encrypted resource: ${portablePath(path.join(label, `${id}.bin`))}`);
    }
  }
}

function checkGeneratedKeySources(failures) {
  for (const relative of generatedKeySources) {
    if (!fs.existsSync(path.join(ROOT, relative))) failures.push(`Missing generated native key source: ${relative}`);
    try {
      execFileSync('git', ['check-ignore', '-q', '--', relative], { cwd: ROOT, stdio: 'ignore' });
    } catch {
      failures.push(`Generated key source is not ignored: ${relative}`);
    }
  }
  if (fs.existsSync(path.join(ROOT, 'capacitor/android/app/src/main/java/net/icomes/bishun/NativeAudioKey.java'))) {
    failures.push('Legacy Java key source must be removed: capacitor/android/app/src/main/java/net/icomes/bishun/NativeAudioKey.java');
  }
}

function isStrippedElf(file) {
  const bytes = fs.readFileSync(file);
  if (bytes.length < 52 || bytes.readUInt32BE(0) !== 0x7f454c46 || bytes[5] !== 1) return false;
  const elf64 = bytes[4] === 2;
  if (!elf64 && bytes[4] !== 1) return false;
  const offset = elf64 ? Number(bytes.readBigUInt64LE(40)) : bytes.readUInt32LE(32);
  const entrySize = bytes.readUInt16LE(elf64 ? 58 : 46);
  const count = bytes.readUInt16LE(elf64 ? 60 : 48);
  const minimumSize = elf64 ? 64 : 40;
  if (offset === 0 && count === 0) return true;
  if (entrySize < minimumSize || count === 0 || offset + entrySize * count > bytes.length) return false;
  for (let index = 0; index < count; index++) {
    if (bytes.readUInt32LE(offset + index * entrySize + 4) === 2) return false;
  }
  return true;
}

function checkNativeLibraries(extracted, failures) {
  for (const abi of expectedAbis) {
    const relative = path.join('lib', abi, 'libnative_audio_key.so');
    const file = path.join(extracted, relative);
    try {
      if (!fs.statSync(file).isFile() || !isStrippedElf(file)) failures.push(`Missing or unstripped native key library: ${portablePath(relative)}`);
    } catch {
      failures.push(`Missing or unreadable native key library: ${portablePath(relative)}`);
    }
  }
}

function checkArchive(archivePath, catalog, failures) {
  const extension = path.extname(archivePath).toLowerCase();
  if (extension !== '.apk' && extension !== '.ipa') {
    failures.push(`Unsupported app archive type: ${path.basename(archivePath)}`);
    return;
  }
  let extracted;
  try {
    if (!fs.statSync(archivePath).isFile()) throw new Error('Not a file');
    extracted = fs.mkdtempSync(path.join(os.tmpdir(), 'bishun-audio-archive-'));
    // R8 resource names can differ only by case; overwrite on case-insensitive hosts
    // instead of letting unzip enter an interactive replacement prompt.
    execFileSync('unzip', ['-oq', archivePath, '-d', extracted], { stdio: 'ignore' });
  } catch {
    failures.push(`Missing, unreadable, or unextractable app archive: ${path.basename(archivePath)}`);
    if (extracted) fs.rmSync(extracted, { recursive: true, force: true });
    return;
  }
  try {
    walk(extracted, (file, name) => {
      if (/\.(mp3|m4a|wav|ogg|webm)$/i.test(name)) failures.push(`Plaintext app audio in archive: ${name}`);
    }, failures, '.');
    if (extension === '.apk') {
      checkEncryptedResources(path.join(extracted, 'assets/secure-audio'), catalog, failures, 'assets/secure-audio');
      checkNativeLibraries(extracted, failures);
    } else {
      const payload = path.join(extracted, 'Payload');
      let apps = [];
      try {
        apps = fs.readdirSync(payload, { withFileTypes: true }).filter(entry => entry.isDirectory() && entry.name.endsWith('.app'));
      } catch {
        // The secure resource check below reports the missing application bundle.
      }
      if (apps.length !== 1) failures.push(`Expected one .app bundle in IPA Payload (${apps.length} found)`);
      if (apps.length === 1) checkEncryptedResources(path.join(payload, apps[0].name, 'SecureAudio'), catalog, failures, `Payload/${apps[0].name}/SecureAudio`);
    }
  } finally {
    fs.rmSync(extracted, { recursive: true, force: true });
  }
}

export function checkPackage({ root = projectRoot, nativeRoot = CAPACITOR, dataRoot = path.join(ROOT, 'data'), strictSync = false, archivePath = null, workspace = true, generatedKeys = true, readings = true } = {}) {
  const failures = [];
  const catalog = loadCatalog(dataRoot, failures, { readings });
  if (workspace) {
    inspectPublicTree(root, 'dist-app', false, failures);
    inspectPublicTree(nativeRoot, 'ios/App/App/public', strictSync, failures);
    inspectPublicTree(nativeRoot, 'android/app/src/main/assets/public', strictSync, failures);
    checkEncryptedResources(path.join(nativeRoot, 'ios/App/App/SecureAudio'), catalog, failures, 'ios/App/App/SecureAudio');
    checkEncryptedResources(path.join(nativeRoot, 'android/app/src/main/assets/secure-audio'), catalog, failures, 'android/app/src/main/assets/secure-audio');
    if (generatedKeys) checkGeneratedKeySources(failures);
  }
  if (archivePath) checkArchive(path.resolve(archivePath), catalog, failures);
  return { failures, catalogCount: catalog.size, readings };
}

function parseArguments(arguments_) {
  let strictSync = false;
  let archivePath = null;
  for (let index = 0; index < arguments_.length; index++) {
    const argument = arguments_[index];
    if (argument === '--strict-sync') strictSync = true;
    else if (argument === '--archive' && arguments_[index + 1]) archivePath = arguments_[++index];
    else throw new Error('Usage: node tools/app-audio/check-package.mjs [--strict-sync] [--archive <path>]');
  }
  return { strictSync, archivePath };
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  try {
    const options = parseArguments(process.argv.slice(2));
    const readings = process.env.VITE_APP_READING_AUDIO === '1';
    const { failures, catalogCount } = checkPackage({ ...options, readings });
    if (failures.length) {
      console.error(failures.join('\n'));
      process.exitCode = 1;
    } else {
      console.log(`PASS: app public trees and ${catalogCount} encrypted resources per platform match the catalogs (readings ${readings ? 'on' : 'off'}); generated key sources are ignored${options.archivePath ? '; archive contents and native libraries passed' : ''}.`);
    }
  } catch (error) {
    console.error(error.message);
    process.exitCode = 1;
  }
}
