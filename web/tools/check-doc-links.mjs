import fs from 'node:fs';
import path from 'node:path';
import { ROOT } from './paths.mjs';

// 默认扫仓库根；--root 可指定其他根（例如只校验子目录）。cwd 不再作为根，避免在 web/ 下跑时假绿。
const argumentList = process.argv.slice(2);
const rootArgument = argumentList.indexOf('--root');
const root = rootArgument >= 0 && argumentList[rootArgument + 1]
  ? path.resolve(argumentList[rootArgument + 1])
  : ROOT;
const excluded = new Set(['.git', 'node_modules', 'dist', 'dist-app', 'build', '.dart_tool', 'Pods', 'DerivedData', '.gradle', '.symlinks', 'ephemeral']);
const files = [];

function walk(directory) {
  for (const entry of fs.readdirSync(directory, { withFileTypes: true })) {
    if (excluded.has(entry.name)) continue;
    const file = path.join(directory, entry.name);
    if (entry.isDirectory()) walk(file);
    else if (entry.isFile() && entry.name.endsWith('.md')) files.push(file);
  }
}

walk(root);
const broken = [];
for (const file of files) {
  const relative = path.relative(root, file);
  const markdown = fs.readFileSync(file, 'utf8');
  for (const match of markdown.matchAll(/\[[^\]]*\]\(([^)]+)\)/g)) {
    let target = match[1].trim();
    if (/^(https?:|mailto:|#|data:)/.test(target)) continue;
    target = target.replace(/^<|>$/g, '').split('#')[0];
    if (!target) continue;
    // The frozen pre-adoption AGENTS backup keeps links relative to its original root location.
    const base = relative === 'docs/archive/AGENTS.pre-collaboration-20261119.md' ? root : path.dirname(file);
    if (!fs.existsSync(path.resolve(base, decodeURIComponent(target)))) broken.push(`${relative} -> ${match[1]}`);
  }
}

if (broken.length) {
  console.error(broken.join('\n'));
  process.exitCode = 1;
} else {
  console.log(`✅ ${files.length} 份 Markdown 的本地相对链接均可解析。`);
}
