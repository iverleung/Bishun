#!/usr/bin/env node
/**
 * 保证 `app/assets/pack/` 齐备且与 `pack-meta.json` 自洽。
 *
 * 背景：pack 是构建产物，按仓库约定不入 Git（根 `.gitignore` 的 `app/assets/pack/`），
 * 但 `app/pubspec.yaml` 声明了该目录为 asset。干净克隆后直接 `flutter build` 会因
 * 目录缺失而失败，且报错只说找不到目录，不提示怎么补。
 *
 * 用法：
 *   node web/tools/app-pack/ensure-pack.mjs            # 缺失或自洽性不符就重建，齐备则跳过
 *   node web/tools/app-pack/ensure-pack.mjs --check    # 只检查，不合格退出 1，不写任何文件
 *
 * 校验口径与运行时一致：pack / idx 的字节数与 sha256 都必须等于 pack-meta.json 的声明。
 */
import { createHash } from 'node:crypto';
import { spawnSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const here = path.dirname(fileURLToPath(import.meta.url));
const PACK_DIR = path.resolve(here, '../../../app/assets/pack');
const BUILD_SCRIPT = path.join(here, 'build-pack.mjs');
const checkOnly = process.argv.includes('--check');

function sha256(file) {
  return createHash('sha256').update(fs.readFileSync(file)).digest('hex');
}

/** 返回 {ok:true, meta} 或 {ok:false, reason}。 */
function inspect() {
  const metaPath = path.join(PACK_DIR, 'pack-meta.json');
  if (!fs.existsSync(metaPath)) return { ok: false, reason: 'pack-meta.json 缺失' };

  let meta;
  try {
    meta = JSON.parse(fs.readFileSync(metaPath, 'utf8'));
  } catch (error) {
    return { ok: false, reason: `pack-meta.json 不可解析：${error.message}` };
  }
  if (!meta.pack || !meta.idx || typeof meta.count !== 'number') {
    return { ok: false, reason: 'pack-meta.json 结构不完整（缺 pack / idx / count）' };
  }

  for (const [name, expect] of [['glyphs.pack', meta.pack], ['glyphs.idx', meta.idx]]) {
    const file = path.join(PACK_DIR, name);
    if (!fs.existsSync(file)) return { ok: false, reason: `${name} 缺失` };
    const size = fs.statSync(file).size;
    if (size !== expect.bytes) {
      return { ok: false, reason: `${name} 大小 ${size} B ≠ meta 声明 ${expect.bytes} B` };
    }
    if (sha256(file) !== expect.sha256) return { ok: false, reason: `${name} 的 sha256 与 meta 不符` };
  }
  return { ok: true, meta };
}

function summarize(meta) {
  return `${meta.count} 字，pack ${meta.pack.bytes} B，idx ${meta.idx.bytes} B`;
}

const before = inspect();
if (before.ok) {
  console.log(`✓ 字形包齐备：${summarize(before.meta)}`);
  process.exit(0);
}

if (checkOnly) {
  console.error(`✗ ${before.reason}`);
  console.error('  先跑 npm run pack:glyphs 生成，再构建 App。');
  process.exit(1);
}

console.log(`… ${before.reason}，正在重新生成字形包`);
const result = spawnSync(process.execPath, [BUILD_SCRIPT], { stdio: 'inherit' });
if (result.status !== 0) {
  console.error(`✗ 生成失败（build-pack.mjs 退出码 ${result.status ?? '未知'}）`);
  process.exit(result.status ?? 1);
}

const after = inspect();
if (!after.ok) {
  console.error(`✗ 生成后仍不合格：${after.reason}`);
  process.exit(1);
}
console.log(`✓ 已生成：${summarize(after.meta)}`);
