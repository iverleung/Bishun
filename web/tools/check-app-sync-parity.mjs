#!/usr/bin/env node
/**
 * M0 基线：比对 dist-app 与双端 Capacitor 同步目录是否一致。
 *
 * 三处产物由不同流程生成，历史上出现过 dist-app 已更新、Android 仍是旧 bundle
 * 的情况。任何一处落后，都不能拿它当行为基准或截图来源。
 *
 * 比较范围：文件是否存在、字节内容（SHA-256）、以及「普通文件 vs 符号链接」的类型差异。
 * 不比较 mode、空目录与符号链接指向的目标内容（字节一致即视为一致）。
 *
 * 用法：
 *   node web/tools/check-app-sync-parity.mjs            # 打印差异，有差异则退出码 1
 *   node web/tools/check-app-sync-parity.mjs --report   # 额外输出基准摘要供写入任务卡
 */
import { createHash } from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { pathToFileURL } from 'node:url';
import { CAPACITOR, WEB } from './paths.mjs';

export const DIST = path.join(WEB, 'dist-app');
export const TARGETS = [
  { name: 'ios', dir: path.join(CAPACITOR, 'ios/App/App/public') },
  { name: 'android', dir: path.join(CAPACITOR, 'android/app/src/main/assets/public') },
];
/** cap sync 会额外注入这两个文件，dist-app 不应有。 */
export const NATIVE_ONLY = new Set(['cordova.js', 'cordova_plugins.js']);

export function walk(root, prefix = '') {
  const out = [];
  for (const entry of fs.readdirSync(path.join(root, prefix), { withFileTypes: true })) {
    const rel = prefix ? `${prefix}/${entry.name}` : entry.name;
    if (entry.isDirectory()) out.push(...walk(root, rel));
    else out.push({ rel, symlink: entry.isSymbolicLink() });
  }
  return out;
}

export function sha256(file) {
  return createHash('sha256').update(fs.readFileSync(file)).digest('hex');
}

/**
 * @returns {{kind: string, file: string}[]} 差异行；空数组表示一致。
 * @throws 当任一目录不存在时抛错，由调用方区分「目录缺失」与「内容差异」。
 */
export function compareTrees(distDir, nativeDir, nativeOnly = NATIVE_ONLY) {
  for (const dir of [distDir, nativeDir]) {
    if (!fs.existsSync(dir)) throw Object.assign(new Error(`目录不存在: ${dir}`), { code: 'ENOENT_DIR' });
  }
  const distEntries = new Map(walk(distDir).map((e) => [e.rel, e]));
  const nativeEntries = new Map(walk(nativeDir).filter((e) => !nativeOnly.has(e.rel)).map((e) => [e.rel, e]));

  const rows = [];
  for (const [rel, entry] of distEntries) {
    const counterpart = nativeEntries.get(rel);
    if (!counterpart) {
      rows.push({ kind: 'missing-in-native', file: rel });
      continue;
    }
    if (entry.symlink !== counterpart.symlink) {
      rows.push({ kind: 'type-differs', file: rel });
      continue;
    }
    if (sha256(path.join(distDir, rel)) !== sha256(path.join(nativeDir, rel))) {
      rows.push({ kind: 'content-differs', file: rel });
    }
  }
  for (const rel of nativeEntries.keys()) {
    if (!distEntries.has(rel)) rows.push({ kind: 'extra-in-native', file: rel });
  }
  return rows;
}

/** 主包与关键入口的哈希，便于把「基准指向哪个 bundle」写进任务卡。 */
export function fingerprint(dir) {
  const files = walk(dir).filter((e) => e.rel.startsWith('assets/') && e.rel.endsWith('.js'));
  const html = path.join(dir, 'index.html');
  return {
    indexHtml: fs.existsSync(html) ? sha256(html).slice(0, 16) : '(none)',
    bundles: Object.fromEntries(files.sort((a, b) => a.rel.localeCompare(b.rel)).map((e) => [e.rel, sha256(path.join(dir, e.rel)).slice(0, 16)])),
  };
}

function main() {
  const distFlag = process.argv.indexOf('--dist');
  const distDir = distFlag > 0 && process.argv[distFlag + 1] ? path.resolve(process.argv[distFlag + 1]) : DIST;
  let failed = false;
  for (const target of TARGETS) {
    let rows;
    try {
      rows = compareTrees(distDir, target.dir);
    } catch (error) {
      failed = true;
      if (error.code === 'ENOENT_DIR') {
        console.log(`✗ ${target.name}: ${error.message}（先跑 npm run app:sync）`);
      } else {
        console.log(`✗ ${target.name}: 无法比较 —— ${error.message}`);
      }
      continue;
    }
    if (rows.length === 0) {
      console.log(`✓ ${target.name}: 与 dist-app 一致（不含 cap sync 注入的 ${[...NATIVE_ONLY].join('、')}）`);
      continue;
    }
    failed = true;
    console.log(`✗ ${target.name}: ${rows.length} 处差异`);
    for (const row of rows.slice(0, 40)) console.log(`  [${row.kind}] ${row.file}`);
    if (rows.length > 40) console.log(`  … 另有 ${rows.length - 40} 处`);
  }

  if (process.argv.includes('--report')) {
    if (!fs.existsSync(distDir)) {
      console.log(`\n✗ 基准摘要跳过：dist-app 不存在（${distDir}）。先跑 npm run app:build。`);
    } else {
      console.log('\n基准摘要（dist-app）:');
      console.log(JSON.stringify(fingerprint(distDir), null, 2));
    }
  }
  process.exit(failed ? 1 : 0);
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) main();
