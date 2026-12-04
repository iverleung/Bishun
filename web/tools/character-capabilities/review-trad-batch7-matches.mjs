#!/usr/bin/env node
// T-0019 核对辅助：在既有覆盖层中查找几何最接近的同向笔画，结果仅供 Owner 逐笔裁定。
import fs from 'node:fs';
import path from 'node:path';

const root = path.resolve(import.meta.dirname, '../..');
const glyphDirectory = path.join(root, 'public/characters/2.0.1');
const overlayDirectory = path.join(root, 'public/character-capabilities/v1');
const manifest = JSON.parse(fs.readFileSync(path.join(overlayDirectory, 'manifest.json'), 'utf8'));
const targets = Array.from('為過務權萬觀臺華歷護蘇蘭驚藥歡獲養藝塊夢舊葉諾莊');
const sampleCount = 24;

function sample(median) {
    const lengths = [];
    let total = 0;
    for (let index = 1; index < median.length; index += 1) {
        const length = Math.hypot(median[index][0] - median[index - 1][0], median[index][1] - median[index - 1][1]);
        lengths.push(length);
        total += length;
    }
    const points = [];
    let segment = 0;
    let segmentStart = 0;
    for (let index = 0; index < sampleCount; index += 1) {
        const distance = total * index / (sampleCount - 1);
        while (segment < lengths.length - 1 && segmentStart + lengths[segment] < distance) {
            segmentStart += lengths[segment];
            segment += 1;
        }
        const ratio = lengths[segment] ? (distance - segmentStart) / lengths[segment] : 0;
        const a = median[segment];
        const b = median[segment + 1];
        points.push([a[0] + (b[0] - a[0]) * ratio, a[1] + (b[1] - a[1]) * ratio]);
    }
    const xs = points.map(point => point[0]);
    const ys = points.map(point => point[1]);
    const minX = Math.min(...xs);
    const minY = Math.min(...ys);
    const scale = Math.max(Math.max(...xs) - minX, Math.max(...ys) - minY, 1);
    return points.map(([x, y]) => [(x - minX) / scale, (y - minY) / scale]);
}

function distance(a, b) {
    let total = 0;
    for (let index = 0; index < a.length; index += 1) total += (a[index][0] - b[index][0]) ** 2 + (a[index][1] - b[index][1]) ** 2;
    return Math.sqrt(total / a.length);
}

const references = [];
for (const [character, entry] of Object.entries(manifest.characters)) {
    if (targets.includes(character)) continue;
    const glyph = JSON.parse(fs.readFileSync(path.join(glyphDirectory, `${character}.json`), 'utf8'));
    const overlay = JSON.parse(fs.readFileSync(path.join(overlayDirectory, entry.file), 'utf8'));
    for (let index = 0; index < glyph.medians.length; index += 1) {
        references.push({ character, index, name: overlay.strokeNames[index], signature: sample(glyph.medians[index]) });
    }
}
const lines = [];
for (const character of targets) {
    const glyph = JSON.parse(fs.readFileSync(path.join(glyphDirectory, `${character}.json`), 'utf8'));
    lines.push(`\n${character}`);
    glyph.medians.forEach((median, index) => {
        const signature = sample(median);
        const matches = references.map(reference => ({ ...reference, score: distance(signature, reference.signature) })).sort((a, b) => a.score - b.score).slice(0, 3);
        lines.push(`${index}\t${matches.map(match => `${match.name}:${match.character}[${match.index}]=${match.score.toFixed(3)}`).join('\t')}`);
    });
}
const output = path.join(root, '../docs/reviews/20261201-trad-batch7-geometry-matches.txt');
fs.writeFileSync(output, `${lines.join('\n')}\n`);
console.log(`已写入几何交叉核对材料：${output}`);
