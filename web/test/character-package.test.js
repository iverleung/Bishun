import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { checkCapabilityPackages } from '../tools/character-capabilities/check-package.mjs';

const source = path.resolve(import.meta.dirname, '../public/character-capabilities/v1');
const relative = 'character-capabilities/v1';

function packageRoot(t, { native = false } = {}) {
    const root = fs.mkdtempSync(path.join(os.tmpdir(), 'bishun-capability-package-'));
    t.after(() => fs.rmSync(root, { recursive: true, force: true }));
    for (const target of ['public', 'dist-app']) {
        fs.mkdirSync(path.join(root, target), { recursive: true });
        fs.cpSync(source, path.join(root, target, relative), { recursive: true });
    }
    if (native) {
        const target = path.join(root, 'ios/App/App/public');
        fs.mkdirSync(target, { recursive: true });
        fs.cpSync(source, path.join(target, relative), { recursive: true });
    }
    return root;
}

test('matching source and dist packages pass while missing native directories are explicit', t => {
    const root = packageRoot(t);
    const result = checkCapabilityPackages({ rootDirectory: root, nativeRootDirectory: root });
    assert.deepEqual(result.failures, []);
    assert.equal(result.checked.length, 1);
    assert.equal(result.checked[0].files, 304);
    assert.equal(result.missingNative.length, 2);
    assert.ok(checkCapabilityPackages({ rootDirectory: root, nativeRootDirectory: root, requireNative: true }).failures.some(message => message.includes('目录不存在')));
});

test('a missing character file fails closed', t => {
    const root = packageRoot(t);
    fs.rmSync(path.join(root, 'dist-app', relative, 'characters/5b78.json'));
    const result = checkCapabilityPackages({ rootDirectory: root, nativeRootDirectory: root });
    assert.ok(result.failures.some(message => message.includes('缺少逐字文件') && message.includes('5b78.json')));
});

test('a one-byte SHA-256 tamper fails closed', t => {
    const root = packageRoot(t);
    fs.appendFileSync(path.join(root, 'dist-app', relative, 'characters/81bd.json'), '\n');
    const result = checkCapabilityPackages({ rootDirectory: root, nativeRootDirectory: root });
    assert.ok(result.failures.some(message => message.includes('SHA-256') && message.includes('81bd.json')));
});

test('manifest version drift fails closed', t => {
    const root = packageRoot(t);
    const manifestPath = path.join(root, 'dist-app', relative, 'manifest.json');
    const manifest = JSON.parse(fs.readFileSync(manifestPath, 'utf8'));
    manifest.version = '9.9.9';
    fs.writeFileSync(manifestPath, JSON.stringify(manifest));
    const result = checkCapabilityPackages({ rootDirectory: root, nativeRootDirectory: root });
    assert.ok(result.failures.some(message => message.includes('version 漂移')));
    assert.ok(result.failures.some(message => message.includes('manifest.json')));
});

test('an existing native package is mandatory and a native hash mismatch fails', t => {
    const root = packageRoot(t, { native: true });
    assert.equal(checkCapabilityPackages({ rootDirectory: root, nativeRootDirectory: root, requireNative: true }).failures.length, 1);
    fs.appendFileSync(path.join(root, 'ios/App/App/public', relative, 'characters/9ad4.json'), ' ');
    const result = checkCapabilityPackages({ rootDirectory: root, nativeRootDirectory: root });
    assert.ok(result.failures.some(message => message.includes('ios/App/App/public') && message.includes('9ad4.json')));
});
