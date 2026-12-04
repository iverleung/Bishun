#!/usr/bin/env node
// T-0012：可重放的 Top 20 来源快照、medians 核对输出与稀疏覆盖层生成。
// 名称语义由 Owner 按当前 medians 逐位复核；脚本负责固定来源候选、字形哈希、差异白名单和音频可解析性。
import fs from 'node:fs';
import path from 'node:path';
import { createHash } from 'node:crypto';
import { fileURLToPath } from 'node:url';
import cnchar from 'cnchar';
import order from 'cnchar-order';
import trad from 'cnchar-trad';

cnchar.use(order);
cnchar.use(trad);

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');
const glyphDirectory = path.join(root, 'public/characters/2.0.1');
const overlayDirectory = path.join(root, 'public/character-capabilities/v1');
const reviewId = 'T-0012-cnchar-trad-3.2.6-medians-review';
const derivedReviewId = 'T-0012-tw-moe-18stroke-medians-review';
const normalize = name => name.replace(/\d+$/, '');

// raw 是 cnchar-trad@3.2.6 + cnchar-order@3.2.6 的原始 order/name 字符串。
// names 是零基逐位裁定；点2 只按项目既有规则归一化为点，含 | 的候选不得直接输出。
const records = [
    { character: '愛', raw: '撇,点,点,撇,点2,横撇|横钩,点2,斜钩|卧钩,点,点,撇,横撇|横钩,捺', names: '撇,点,点,撇,点,横钩,点,卧钩,点,点,撇,横撇,捺' },
    { character: '語', raw: '点,横,横,横,竖,横折,横,横,竖,横折,横,竖,横折,横', names: '点,横,横,横,竖,横折,横,横,竖,横折,横,竖,横折,横' },
    { character: '書', raw: '横折,横,横,横,竖,横,竖,横折,横,横', names: '横折,横,横,横,竖,横,竖,横折,横,横' },
    { character: '門', raw: '横折,横,横,竖,竖,横折钩,横,横', names: '竖,横折,横,横,竖,横折钩,横,横' },
    { character: '馬', raw: '横,竖,横,横,竖,横折钩,点2,点,点,点', names: '横,竖,横,横,竖,横折钩,点,点,点,点' },
    { character: '魚', raw: '撇,横撇|横钩,竖,横折,横,竖,横,点2,点,点,点', names: '撇,横撇,竖,横折,横,竖,横,点,点,点,点' },
    { character: '車', raw: '横,竖,横折,横,横,横,竖', names: '横,竖,横折,横,横,横,竖' },
    { character: '東', raw: '横,竖,横折,横,横,竖,撇,捺', names: '横,竖,横折,横,横,竖,撇,捺' },
    { character: '飛', raw: '横斜钩,撇,点,撇,横斜钩,撇,点,撇,竖', names: '横斜钩,撇,点,撇,撇,横斜钩,撇,点,竖' },
    { character: '雲', raw: '横,点2,横撇|横钩,竖,点,点,点,点,横,横,撇折,点', names: '横,点,横钩,竖,点,点,点,点,横,横,撇折,点' },
    { character: '電', raw: '横,点2,横撇|横钩,竖,点,点,点,点,竖,横折,横,横,竖弯钩', names: '横,点,横钩,竖,点,点,点,点,竖,横折,横,横,竖弯钩' },
    { character: '龍', raw: '点,横,点,撇,横,竖,横折钩,横,横,横,竖折撇|竖折折,横,竖弯钩,横,横,横', names: '点,横,点,撇,横,竖,横折钩,横,横,横,竖折撇,横,竖弯钩,横,横,横' },
    { character: '龜', raw: '撇,竖,横折,横,竖,横折,撇,点,横,竖弯钩,横折,横,横,横折,横,横', names: '撇,横撇,竖,横折,横,横,竖,竖弯钩,横折,横,横,横折,横,横,横折,撇,点,横', dataset: 'tw-moe-18stroke-derived' },
    { character: '鬱', raw: '横,竖,撇,点,撇,横,横,竖,竖弯,竖,横,竖,撇,点,点2,横撇|横钩,撇,点,点,点,点,点,竖弯,竖,撇,竖弯钩,撇,撇,撇', names: '横,竖,撇,点,撇,横,横,竖,竖弯,竖,横,竖,撇,点,点,横钩,撇,点,点,点,点,点,竖弯,竖,撇,竖弯钩,撇,撇,撇' },
    { character: '簡', raw: '撇,横,点,撇,横,点,横折,横,横,竖,竖,横折钩,横,横,竖,横折,横,横', names: '撇,横,点,撇,横,点,竖,横折,横,横,竖,横折钩,横,横,竖,横折,横,横' },
    { character: '筆', raw: '撇,横,点,撇,横,点,横折,横,横,横,横,竖', names: '撇,横,点,撇,横,点,横折,横,横,横,横,竖' },
    { character: '鳥', raw: '撇,竖,横折,横,横,横,横折钩,点2,点,点,点', names: '撇,竖,横折,横,横,横,横折钩,点,点,点,点' },
    { character: '長', raw: '横,竖,横,横,横,竖提,撇,捺', names: '横,竖,横,横,横,竖提,撇,捺' },
    { character: '風', raw: '撇,横斜钩,撇,竖,横折,横,竖,横,点', names: '撇,横斜钩,撇,竖,横折,横,竖,横,点' },
    { character: '國', raw: '竖,横折,横,竖,横折,横,提,斜钩|卧钩,撇,点,横', names: '竖,横折,横,竖,横折,横,提,斜钩,撇,点,横' },
].map(record => ({ ...record, rawNames: record.raw.split(','), names: record.names.split(','), dataset: record.dataset ?? 'cnchar-trad-order' }));

const expectedCharacters = '愛語書門馬魚車東飛雲電龍龜鬱簡筆鳥長風國';
if (records.map(record => record.character).join('') !== expectedCharacters) throw new Error('Top 20 顺序或字符集漂移');
const mediansOverrides = {
    飛: { 4: '撇', 5: '横斜钩', 6: '撇', 7: '点' },
    門: { 0: '竖', 1: '横折', 3: '横' },
    簡: { 6: '竖', 7: '横折', 9: '横' },
};
const checksums = JSON.parse(fs.readFileSync(path.join(glyphDirectory, 'checksums.json'), 'utf8'));
const audioV1 = JSON.parse(fs.readFileSync(path.join(root, '../data/resources/stroke-audio-catalog.json'), 'utf8'));
const audioV2 = JSON.parse(fs.readFileSync(path.join(root, '../data/resources/stroke-audio-v2-catalog.json'), 'utf8'));
const audioV1Names = new Set(audioV1.items.map(item => item.text));
const audioV2Items = new Map(audioV2.items.map(item => [item.text, item]));
const manifestPath = path.join(overlayDirectory, 'manifest.json');
const manifest = JSON.parse(fs.readFileSync(manifestPath, 'utf8'));

function direction([x1, y1], [x2, y2]) {
    const dx = x2 - x1;
    const dy = y2 - y1;
    if (dx === 0 && dy === 0) return '停';
    const horizontal = dx > 0 ? '右' : '左';
    const vertical = dy > 0 ? '上' : '下';
    if (Math.abs(dx) < 8) return vertical;
    if (Math.abs(dy) < 8) return horizontal;
    return horizontal + vertical;
}

function medianEvidence(median) {
    const directions = [];
    for (let index = 1; index < median.length; index += 1) {
        const value = direction(median[index - 1], median[index]);
        if (value !== '停' && directions.at(-1) !== value) directions.push(value);
    }
    return `${JSON.stringify(median[0])}→${JSON.stringify(median.at(-1))}；${directions.join('→')}`;
}

for (const record of records) {
    const { character, raw, rawNames, names, dataset } = record;
    const glyphPath = path.join(glyphDirectory, `${character}.json`);
    const glyphBytes = fs.readFileSync(glyphPath);
    const glyph = JSON.parse(glyphBytes.toString('utf8'));
    const glyphSha256 = createHash('sha256').update(glyphBytes).digest('hex');
    const strokeCount = glyph.strokes.length;
    if (glyphSha256 !== checksums[`${character}.json`]) throw new Error(`${character}: 字形实际哈希与 checksums 不一致`);
    if (glyph.medians.length !== strokeCount) throw new Error(`${character}: strokes 与 medians 数量不一致`);
    const sourceResult = cnchar.stroke(character, 'order', 'name');
    const sourceNames = Array.isArray(sourceResult[0]) ? sourceResult[0] : sourceResult;
    const actualRaw = sourceNames.join(',');
    if (actualRaw !== raw) throw new Error(`${character}: cnchar 3.2.6 原始候选漂移`);
    if (names.length !== strokeCount || names.some(name => !name || name.includes('|'))) throw new Error(`${character}: 裁定名称不完整`);
    if (character === '龜') {
        if (strokeCount !== 18 || rawNames.length !== 16 || dataset !== 'tw-moe-18stroke-derived') throw new Error('龜: 必须保留 18/16 差异及派生来源');
    } else {
        if (rawNames.length !== strokeCount) throw new Error(`${character}: 非龜字符来源与字形笔数不一致`);
        for (let index = 0; index < strokeCount; index += 1) {
            const candidates = rawNames[index].split('|').map(normalize);
            const override = mediansOverrides[character]?.[index];
            if (override) {
                if (names[index] !== override) throw new Error(`${character}[${index}]: 未使用已核对的 medians 笔形`);
            } else if (!candidates.includes(names[index])) {
                throw new Error(`${character}[${index}]: ${names[index]} 不在来源候选或显差异白名单中`);
            }
        }
    }
    for (const name of new Set(names)) {
        if (!audioV1Names.has(name)) throw new Error(`${character}: v1 音频目录无法解析 ${name}`);
        const audio = audioV2Items.get(name);
        if (!audio) throw new Error(`${character}: v2 音频目录无法解析 ${name}`);
        const audioPath = path.join(root, 'public', audio.url.replace(/^\//, ''));
        if (!fs.existsSync(audioPath)) throw new Error(`${character}: ${name} 音频文件不存在`);
    }

    const source = dataset === 'tw-moe-18stroke-derived' ? 'tw-moe-18stroke-derived' : 'cnchar-trad-order';
    const overlay = {
        glyphSha256,
        strokeCount,
        strokeNames: names,
        strokeNameStatus: 'complete',
        strokeNameMeta: names.map((name, index) => ({
            index,
            raw: character === '龜' ? name : rawNames[index],
            normalized: name,
            decision: 'provisional',
            source,
            review: character === '龜' ? derivedReviewId : reviewId,
        })),
    };
    const file = `characters/${character.codePointAt(0).toString(16)}.json`;
    fs.writeFileSync(path.join(overlayDirectory, file), `${JSON.stringify(overlay, null, 2)}\n`);
    manifest.characters[character] = { file, strokeCount, glyphSha256, dataset };

    console.log(`\n${character}: glyph=${strokeCount}, cnchar=${rawNames.length}, sha256=${glyphSha256}`);
    names.forEach((name, index) => {
        console.log(`${index}\t${character === '龜' ? 'derived' : rawNames[index]}\t${name}\t${medianEvidence(glyph.medians[index])}`);
    });
}

manifest.version = '1.2.0';
if (!manifest.datasets.some(dataset => dataset.id === 'tw-moe-18stroke-derived')) {
    manifest.datasets.push({
        id: 'tw-moe-18stroke-derived',
        version: 'T-0012-tw-moe-2021',
        status: 'provisional',
        license: 'project-internal',
        source: '台湾标准 18 画龟部字形；按 public/characters/2.0.1/龜.json 的 18 个 medians 逐位派生，未直接采用 cnchar-trad 的 16 画候选',
    });
}
fs.writeFileSync(manifestPath, `${JSON.stringify(manifest, null, 2)}\n`);
console.log(`\n已生成 Top 20 覆盖层；manifest v${manifest.version}，共 ${Object.keys(manifest.characters).length} 字。`);
