import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';

const root = path.resolve(import.meta.dirname, '../..');
const readingCatalog = JSON.parse(fs.readFileSync(path.join(root, 'resources/reading-audio-v2-catalog.json'), 'utf8'));
const strokeCatalog = JSON.parse(fs.readFileSync(path.join(root, 'resources/stroke-audio-v2-catalog.json'), 'utf8'));
const items = [
  ...readingCatalog.items.map(item => ({ id: item.id, url: item.url })),
  ...strokeCatalog.items.map(item => ({ id: item.id, url: item.url })),
];
if (new Set(items.map(item => item.id)).size !== items.length) throw new Error('Duplicate native audio IDs');
const key = crypto.randomBytes(32);
const mask = crypto.randomBytes(32);
const obfuscated = Buffer.from(key.map((value, index) => value ^ mask[index]));
const swiftBytes = bytes => bytes.map(value => `0x${value.toString(16).padStart(2, '0')}`).join(', ');
const cppBytes = bytes => Array.from(bytes, value => `0x${value.toString(16).padStart(2, '0')}`).join(', ');

for (const directory of [
  path.join(root, 'ios/App/App/SecureAudio'),
  path.join(root, 'android/app/src/main/assets/secure-audio'),
]) {
  fs.rmSync(directory, { recursive: true, force: true });
  fs.mkdirSync(directory, { recursive: true });
  for (const item of items) {
    const plaintext = fs.readFileSync(path.join(root, 'public', item.url.replace(/^\//, '')));
    const nonce = crypto.randomBytes(12);
    const cipher = crypto.createCipheriv('aes-256-gcm', key, nonce);
    const encrypted = Buffer.concat([cipher.update(plaintext), cipher.final()]);
    const sealed = Buffer.concat([nonce, cipher.getAuthTag(), encrypted]);
    const decipher = crypto.createDecipheriv('aes-256-gcm', key, sealed.subarray(0, 12));
    decipher.setAuthTag(sealed.subarray(12, 28));
    const verified = Buffer.concat([decipher.update(sealed.subarray(28)), decipher.final()]);
    if (!verified.equals(plaintext)) throw new Error(`Ciphertext verification failed: ${item.id}`);
    fs.writeFileSync(path.join(directory, `${item.id}.bin`), sealed);
  }
}

fs.writeFileSync(path.join(root, 'ios/App/App/NativeAudioKey.swift'), `// Generated locally; never commit key material.\nimport Foundation\n\nenum NativeAudioKey {\n    static let masked: [UInt8] = [${swiftBytes(obfuscated)}]\n    static let mask: [UInt8] = [${swiftBytes(mask)}]\n    static var value: Data { Data(masked.enumerated().map { $0.element ^ mask[$0.offset] }) }\n}\n`);
const androidCppDirectory = path.join(root, 'android/app/src/main/cpp');
fs.mkdirSync(androidCppDirectory, { recursive: true });
fs.writeFileSync(path.join(androidCppDirectory, 'native_audio_key_material.cpp'), `// Generated locally; never commit key material.\n#include <array>\n#include <cstdint>\n\nnamespace bishun::audio {\nextern const std::array<std::uint8_t, 32> maskedKey = { ${cppBytes(obfuscated)} };\nextern const std::array<std::uint8_t, 32> keyMask = { ${cppBytes(mask)} };\n}  // namespace bishun::audio\n`);
// Remove the legacy DEX key source so Debug builds cannot retain the old key material.
fs.rmSync(path.join(root, 'android/app/src/main/java/net/icomes/bishun/NativeAudioKey.java'), { force: true });
console.log(`Prepared ${items.length} AES-256-GCM recordings; generated key files are ignored by Git.`);
