import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import test, { after } from 'node:test';
import { compareTrees, fingerprint, NATIVE_ONLY } from '../tools/check-app-sync-parity.mjs';

/** fixture 落在项目 tmp/（已被 Git 忽略），不用系统临时目录。 */
const TMP = path.resolve(import.meta.dirname, '../../tmp');
const roots = [];

function fixture(files) {
  fs.mkdirSync(TMP, { recursive: true });
  const root = fs.mkdtempSync(path.join(TMP, 'parity-'));
  roots.push(root);
  for (const [rel, content] of Object.entries(files)) {
    const file = path.join(root, rel);
    fs.mkdirSync(path.dirname(file), { recursive: true });
    fs.writeFileSync(file, content);
  }
  return root;
}

after(() => {
  for (const root of roots) fs.rmSync(root, { recursive: true, force: true });
});

test('三处一致时无差异', () => {
  const dist = fixture({ 'index.html': '<html>', 'assets/main.js': 'console.log(1)' });
  const native = fixture({ 'index.html': '<html>', 'assets/main.js': 'console.log(1)' });
  assert.deepEqual(compareTrees(dist, native), []);
});

test('dist 有而 native 缺 → missing-in-native', () => {
  const dist = fixture({ 'index.html': 'a', 'assets/only.js': 'x' });
  const native = fixture({ 'index.html': 'a' });
  assert.deepEqual(compareTrees(dist, native), [{ kind: 'missing-in-native', file: 'assets/only.js' }]);
});

test('同名文件内容不同 → content-differs', () => {
  const dist = fixture({ 'assets/main.js': 'new bundle' });
  const native = fixture({ 'assets/main.js': 'old bundle' });
  assert.deepEqual(compareTrees(dist, native), [{ kind: 'content-differs', file: 'assets/main.js' }]);
});

test('native 多出文件 → extra-in-native', () => {
  const dist = fixture({ 'index.html': 'a' });
  const native = fixture({ 'index.html': 'a', 'assets/stale.js': 'x' });
  assert.deepEqual(compareTrees(dist, native), [{ kind: 'extra-in-native', file: 'assets/stale.js' }]);
});

test('cap sync 注入文件不计入差异，但同名的嵌套路径要计', () => {
  const dist = fixture({ 'index.html': 'a' });
  const native = fixture({ 'index.html': 'a', 'cordova.js': 'x', 'cordova_plugins.js': 'y' });
  assert.deepEqual(compareTrees(dist, native), []);
  assert.deepEqual(compareTrees(dist, native, new Set()), [
    { kind: 'extra-in-native', file: 'cordova.js' },
    { kind: 'extra-in-native', file: 'cordova_plugins.js' },
  ]);
  const nested = fixture({ 'index.html': 'a', 'assets/cordova.js': 'z' });
  assert.deepEqual(compareTrees(dist, nested), [{ kind: 'extra-in-native', file: 'assets/cordova.js' }]);
  assert.ok(NATIVE_ONLY.has('cordova.js'));
});

test('一侧是符号链接、另一侧是普通文件 → type-differs', () => {
  const dist = fixture({ 'assets/main.js': 'same bytes' });
  const native = fixture({ 'assets/main.js': 'same bytes' });
  fs.rmSync(path.join(dist, 'assets/main.js'));
  fs.symlinkSync('main.js', path.join(dist, 'assets/main.js'));
  assert.deepEqual(compareTrees(dist, native), [{ kind: 'type-differs', file: 'assets/main.js' }]);
});

test('空文件与非空文件 → content-differs；两边都空 → 一致', () => {
  const dist = fixture({ 'index.html': 'a', 'empty.txt': '' });
  const native = fixture({ 'index.html': 'a', 'empty.txt': '' });
  assert.deepEqual(compareTrees(dist, native), []);
  fs.writeFileSync(path.join(native, 'empty.txt'), 'x');
  assert.deepEqual(compareTrees(dist, native), [{ kind: 'content-differs', file: 'empty.txt' }]);
});

test('大小写不同视为两个文件', () => {
  const dist = fixture({ 'assets/Main.js': 'a' });
  const native = fixture({ 'assets/main.js': 'a' });
  const rows = compareTrees(dist, native).map((row) => `${row.kind}:${row.file}`).sort();
  assert.deepEqual(rows, ['extra-in-native:assets/main.js', 'missing-in-native:assets/Main.js']);
});

test('目录不存在时抛出可识别的 ENOENT_DIR，而不是静默通过', () => {
  const dist = fixture({ 'index.html': 'a' });
  const missing = path.join(TMP, 'parity-does-not-exist');
  assert.throws(() => compareTrees(dist, missing), (error) => error.code === 'ENOENT_DIR');
  assert.throws(() => compareTrees(missing, dist), (error) => error.code === 'ENOENT_DIR');
});

test('fingerprint 只覆盖 assets 下的 js 与 index.html', () => {
  const dir = fixture({ 'index.html': '<html>', 'assets/main.js': 'a', 'assets/style.css': 'b', 'characters/1.json': 'c' });
  const print = fingerprint(dir);
  assert.equal(Object.keys(print.bundles).length, 1);
  assert.match(print.indexHtml, /^[0-9a-f]{16}$/);
});
