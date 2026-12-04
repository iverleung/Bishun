#!/usr/bin/env node
// T-0016：可重放的第四批 50 字来源快照、medians 核对与稀疏覆盖层生成。
// raw 固定 cnchar-trad@3.2.6 原始候选；names 由 Owner 逐位核对当前 medians 后裁定。
import fs from 'node:fs';
import path from 'node:path';
import { createHash } from 'node:crypto';
import cnchar from 'cnchar';
import order from 'cnchar-order';
import trad from 'cnchar-trad';

cnchar.use(order);
cnchar.use(trad);

const root = path.resolve(import.meta.dirname, '../..');
const glyphDirectory = path.join(root, 'public/characters/2.0.1');
const overlayDirectory = path.join(root, 'public/character-capabilities/v1');
const reviewId = 'T-0016-cnchar-trad-3.2.6-medians-review';
const normalize = name => name.replace(/\d+$/, '');
const expectedCharacters = '親議證轉準遠單羅擊連調團價黨級離請際復線滿視須寫稱醫專費盡較僅選紅響雖參眾構節維劃敵陳態興驗責營夠續';
const records = [
    { character: '親', raw: '点,横,点,撇,横,横,竖钩,撇,点,竖,横折,横,横,横,撇,竖弯钩', names: '点,横,点,撇,横,横,竖钩,撇,点,竖,横折,横,横,横,撇,竖弯钩' },
    { character: '議', raw: '点,横,横,横,竖,横折,横,点,撇,横,横,竖,横,撇,横,竖钩,提,斜钩|卧钩,撇,点', names: '点,横,横,横,竖,横折,横,点,撇,横,横,竖,横,撇,横,竖钩,提,斜钩,撇,点' },
    { character: '證', raw: '点,横,横,横,竖,横折,横,横撇|横钩,点,撇,撇,捺,横,竖,横折,横,点,撇,横', names: '点,横,横,横,竖,横折,横,横撇,点,撇,撇,捺,横,竖,横折,横,点,撇,横' },
    { character: '轉', raw: '横,竖,横折,横,横,横,竖,横,竖,横折,横,横,竖,提,点,横,竖钩,点', names: '横,竖,横折,横,横,横,竖,横,竖,横折,横,横,竖,提,点,横,竖钩,点' },
    { character: '準', raw: '点,点,提,撇,竖,点,横,横,横,竖,横,横,竖', names: '点,点,提,撇,竖,点,横,横,横,竖,横,横,竖' },
    { character: '遠', raw: '横,竖,横,竖,横折,横,撇,竖,撇,点,点,横折折撇,捺', names: '横,竖,横,竖,横折,横,撇,竖提,撇,点,点,横折折撇,捺' },
    { character: '單', raw: '竖,横折,横,竖,横折,横,竖,横折,横,横,横,竖', names: '竖,横折,横,竖,横折,横,竖,横折,横,横,横,竖' },
    { character: '羅', raw: '竖,横折,竖,竖,横,撇折,撇折,点,点2,点,点,撇,竖,点,横,横,横,竖,横', names: '竖,横折,竖,竖,横,撇折,撇折,点,点,点,点,撇,竖,点,横,横,横,竖,横' },
    { character: '擊', raw: '横,竖,横折,横,横,横,竖,竖弯,竖,撇,横折折|横折弯,横撇|横钩,捺,撇,横,横,竖钩', names: '横,竖,横折,横,横,横,竖,竖弯,竖,撇,横折弯,横撇,捺,撇,横,横,竖钩' },
    { character: '連', raw: '横,竖,横折,横,横,横,竖,点,横折折撇,捺', names: '横,竖,横折,横,横,横,竖,点,横折折撇,捺' },
    { character: '調', raw: '点,横,横,横,竖,横折,横,撇,横折钩,横,竖,横,竖,横折,横', names: '点,横,横,横,竖,横折,横,撇,横折钩,横,竖,横,竖,横折,横' },
    { character: '團', raw: '竖,横折,横,竖,横折,横,横,竖,提,点,横,竖钩,点,横', names: '竖,横折,横,竖,横折,横,横,竖,提,点,横,竖钩,点,横' },
    { character: '價', raw: '撇,竖,横,竖,横折,竖,竖,横,竖,横折,横,横,横,撇,点', names: '撇,竖,横,竖,横折,竖,竖,横,竖,横折,横,横,横,撇,点' },
    { character: '黨', raw: '竖,点,撇,点2,横撇|横钩,竖,横折,横,竖,横折,点,撇,横,竖,横,横,点2,点,点,点', names: '竖,点,撇,点,横钩,竖,横折,横,竖,横折,点,撇,横,竖,横,横,点,点,点,点' },
    { character: '級', raw: '撇折,撇折,点,点2,点,点,撇,横折折撇,捺', names: '撇折,撇折,点,点,点,点,撇,横折折撇,捺' },
    { character: '離', raw: '点,横,撇,点,竖弯,竖,竖,横折钩,撇折,点,撇,竖,点,横,横,横,竖,横', names: '点,横,撇,点,竖弯,竖,竖,横折钩,撇折,点,撇,竖,点,横,横,横,竖,横' },
    { character: '請', raw: '点,横,横,横,竖,横折,横,横,横,竖,横,竖,横折钩,横,横', names: '点,横,横,横,竖,横折,横,横,横,竖,横,竖,横折钩,横,横' },
    { character: '際', raw: '横折折折钩|横撇弯钩,竖,撇,横撇|横钩,点,点,横撇|横钩,捺,横,横,竖钩,撇,点', names: '横撇弯钩,竖,撇,横撇,点,点,横撇,捺,横,横,竖钩,撇,点' },
    { character: '復', raw: '撇,撇,竖,撇,横,竖,横折,横,横,撇,横撇|横钩,捺', names: '撇,撇,竖,撇,横,竖,横折,横,横,撇,横撇,捺' },
    { character: '線', raw: '撇折,撇折,点,点2,点,点,撇,竖,横折,横,横,竖钩,横撇|横钩,撇,捺', names: '撇折,撇折,点,点,点,点,撇,竖,横折,横,横,竖钩,横撇,撇,捺' },
    { character: '滿', raw: '点,点,提,横,竖,竖,横,竖,横折钩,竖,撇,点,撇,点', names: '点,点,提,横,竖,竖,横,竖,横折钩,竖,撇,点,撇,点' },
    { character: '視', raw: '点,横撇|横钩,竖,点,竖,横折,横,横,横,撇,竖弯钩', names: '点,横撇,竖,点,竖,横折,横,横,横,撇,竖弯钩' },
    { character: '須', raw: '撇,撇,撇,横,撇,竖,横折,横,横,横,撇,点', names: '撇,撇,撇,横,撇,竖,横折,横,横,横,撇,点' },
    { character: '寫', raw: '点,点2,横撇|横钩,撇,竖,横,横折,横,横,撇,横折钩,点2,点,点,点', names: '点,点,横钩,撇,竖,横,横折,横,横,撇,横折钩,点,点,点,点' },
    { character: '稱', raw: '撇,横,竖,撇,点,撇,点,点,撇,竖,横折钩,竖,横,横', names: '撇,横,竖,撇,点,撇,点,点,撇,竖,横折钩,横,竖,横' },
    { character: '醫', raw: '横,撇,横,横,撇,点,竖弯,撇,横折折|横折弯,横撇|横钩,点,横,竖,横折,撇,竖弯,横,横', names: '横,撇,横,横,撇,点,竖弯,撇,横折弯,横撇,捺,横,竖,横折,撇,竖弯,横,横' },
    { character: '專', raw: '横,竖,横折,横,横,竖,横,点,横,竖钩,点', names: '横,竖,横折,横,横,竖,横,点,横,竖钩,点' },
    { character: '費', raw: '横折,横,竖折折钩,撇,竖,竖,横折,横,横,横,撇,点', names: '横折,横,竖折折钩,撇,竖,竖,横折,横,横,横,撇,点' },
    { character: '盡', raw: '横折,横,横,竖,横,点2,点,点,点,竖,横折,竖,竖,横', names: '横折,横,横,竖,横,点,点,点,点,竖,横折,竖,竖,横' },
    { character: '較', raw: '横,竖,横折,横,横,横,竖,点,横,撇,点,撇,捺', names: '横,竖,横折,横,横,横,竖,点,横,撇,点,撇,捺' },
    { character: '僅', raw: '撇,竖,横,竖,竖,横,竖,横折,横,横,横,竖,横', names: '撇,竖,横,竖,竖,横,竖,横折,横,横,横,竖,横' },
    { character: '選', raw: '横折,横,竖弯钩,横折,横,竖弯钩,横,竖,竖,横,撇,点,点,横折折撇,捺', names: '横折,横,竖弯钩,横折,横,竖弯钩,横,竖,竖,横,撇,点,点,横折折撇,捺' },
    { character: '紅', raw: '撇折,撇折,点,点2,点,点,横,竖,横', names: '撇折,撇折,点,点,点,点,横,竖,横' },
    { character: '響', raw: '撇折,撇折,撇,点,横折,横,横,竖提,点,横折折折钩|横撇弯钩,竖,点,横,点,撇,横,竖,横折,横,横', names: '撇折,撇折,撇,点,横折,横,横,竖提,点,横撇弯钩,竖,点,横,点,撇,横,竖,横折,横,横' },
    { character: '雖', raw: '竖,横折,横,竖,横折,横,竖,横,点,撇,竖,点,横,横,横,竖,横', names: '竖,横折,横,竖,横折,横,竖,横,点,撇,竖,点,横,横,横,竖,横' },
    { character: '參', raw: '撇折,点,撇折,点,撇折,点,撇,捺,撇,撇,撇', names: '撇折,点,撇折,点,撇折,点,撇,捺,撇,撇,撇' },
    { character: '眾', raw: '竖,横折,竖,竖,横,撇,竖,撇,点,撇,捺', names: '竖,横折,竖,竖,横,撇,竖,撇,点,撇,捺' },
    { character: '構', raw: '横,竖,撇,点,横,横,竖,竖,横,竖,横折钩,竖,横,横', names: '横,竖,撇,点,横,横,竖,竖,横,竖,横折钩,横,竖,横' },
    { character: '節', raw: '撇,横,点,撇,横,点,横折,横,横,竖提,点,横折钩,竖', names: '撇,横,点,撇,横,点,横折,横,横,竖提,点,横折钩,竖' },
    { character: '維', raw: '撇折,撇折,点,点2,点,点,撇,竖,点,横,横,横,竖,横', names: '撇折,撇折,点,点,点,点,撇,竖,点,横,横,横,竖,横' },
    { character: '劃', raw: '横折,横,横,横,竖,横,竖,横折,横,竖,横,提,竖,竖钩', names: '横折,横,横,横,竖,横,竖,横折,横,竖,横,提,竖,竖钩' },
    { character: '敵', raw: '点,横,点,撇,竖,横折钩,横,竖,竖,横折,横,撇,横,撇,捺', names: '点,横,点,撇,竖,横折钩,横,竖,竖,横折,横,撇,横,撇,捺' },
    { character: '陳', raw: '横折折折钩|横撇弯钩,竖,横,竖,横折,横,横,竖,撇,捺', names: '横撇弯钩,竖,横,竖,横折,横,横,竖,撇,捺' },
    { character: '態', raw: '撇折,点,竖,横折钩,横,横,撇,竖弯钩,撇,竖弯钩,点2,斜钩|卧钩,点,点', names: '撇折,点,竖,横折钩,横,横,撇,竖弯钩,撇,竖弯钩,点,卧钩,点,点' },
    { character: '興', raw: '撇,竖,横,横,竖,横折,横,竖,横折,横,横折,横,横,横,撇,点', names: '撇,竖,横,横,竖,横折,横,竖,横折,横,横撇,横,横,横,撇,点' },
    { character: '驗', raw: '横,竖,横,横,竖,横折钩,点2,点,点,点,撇,捺,横,竖,横折,横,竖,横折,横,撇,点,撇,点', names: '横,竖,横,横,竖,横折钩,点,点,点,点,撇,捺,横,竖,横折,横,竖,横折,横,撇,点,撇,点' },
    { character: '責', raw: '横,横,竖,横,竖,横折,横,横,横,撇,点', names: '横,横,竖,横,竖,横折,横,横,横,撇,点' },
    { character: '營', raw: '点2,撇,撇,点,点2,撇,撇,点,点2,横撇|横钩,竖,横折,横,竖,横折,横', names: '点,撇,撇,点,点,撇,撇,点,点,横钩,竖,横折,横,竖,横折,横' },
    { character: '夠', raw: '撇,横撇|横钩,点,撇,横撇|横钩,点,撇,横折钩,竖,横折,横', names: '撇,横撇,点,撇,横撇,点,撇,横折钩,竖,横折,横' },
    { character: '續', raw: '撇折,撇折,点,点2,点,点,横,竖,横,竖,横折,竖,竖,横,竖,横折,横,横,横,撇,点', names: '撇折,撇折,点,点,点,点,横,竖,横,竖,横折,竖,竖,横,竖,横折,横,横,横,撇,点' },
];

// 无 | 候选若与当前 medians 不一致，只能在这里逐位登记，不能静默改名。
const mediansOverrides = {
    遠: { 7: '竖提' },
    稱: { 11: '横', 12: '竖' },
    醫: { 10: '捺' },
    構: { 11: '横', 12: '竖' },
    興: { 10: '横撇' },
};
const readingAdditions = {
    親: ['qīn', 'qìng'],
    議: ['yì'],
    證: ['zhèng'],
    轉: ['zhuǎn', 'zhuàn', 'zhuǎi'],
    單: ['dān', 'shàn', 'chán'],
    羅: ['luó'],
    擊: ['jī'],
    連: ['lián'],
    調: ['tiáo', 'diào'],
    團: ['tuán'],
    價: ['jià', 'jie'],
    級: ['jí'],
    離: ['lí'],
    請: ['qǐng'],
    際: ['jì'],
    線: ['xiàn'],
    滿: ['mǎn'],
    視: ['shì'],
    須: ['xū'],
    醫: ['yī'],
    費: ['fèi'],
    盡: ['jìn', 'jǐn'],
    較: ['jiào'],
    僅: ['jǐn', 'jìn'],
    選: ['xuǎn'],
    紅: ['hóng', 'gōng'],
    雖: ['suī'],
    眾: ['zhòng'],
    構: ['gòu'],
    節: ['jié', 'jiē'],
    維: ['wéi'],
    敵: ['dí'],
    陳: ['chén'],
    興: ['xīng', 'xìng'],
    驗: ['yàn'],
    責: ['zé', 'zhài'],
    營: ['yíng'],
    續: ['xù'],
};

const checksums = JSON.parse(fs.readFileSync(path.join(glyphDirectory, 'checksums.json'), 'utf8'));
const audioV1 = JSON.parse(fs.readFileSync(path.join(root, '../data/resources/stroke-audio-catalog.json'), 'utf8'));
const audioV2 = JSON.parse(fs.readFileSync(path.join(root, '../data/resources/stroke-audio-v2-catalog.json'), 'utf8'));
const audioV1Names = new Set(audioV1.items.map(item => item.text));
const audioV2Items = new Map(audioV2.items.map(item => [item.text, item]));
const manifestPath = path.join(overlayDirectory, 'manifest.json');
const manifest = JSON.parse(fs.readFileSync(manifestPath, 'utf8'));
const queue = JSON.parse(fs.readFileSync(path.join(root, '../docs/验收记录/trad-stroke-review-queue.json'), 'utf8'));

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

const inspectOnly = records.some(record => record.raw == null || record.names == null) || process.argv.includes('--inspect');
const requested = process.argv.slice(2).filter(argument => !argument.startsWith('--')).join('');
const inspectedRecords = requested ? records.filter(record => requested.includes(record.character)) : records;
const inspection = [];
for (const record of inspectedRecords) {
    const { character } = record;
    const glyphBytes = fs.readFileSync(path.join(glyphDirectory, `${character}.json`));
    const glyph = JSON.parse(glyphBytes.toString('utf8'));
    const sourceResult = cnchar.stroke(character, 'order', 'name');
    const sourceNames = Array.isArray(sourceResult[0]) ? sourceResult[0] : sourceResult;
    const queued = queue.queue.find(item => item.character === character);
    inspection.push(`\n${character}: glyph=${glyph.strokes.length}, cnchar=${sourceNames.length}, reading=${queued?.readingAvailability ?? 'not-queued'}`);
    inspection.push(`raw: ${sourceNames.join(',')}`);
    sourceNames.forEach((raw, index) => {
        inspection.push(`${index}\t${raw}\t${glyph.medians[index] ? medianEvidence(glyph.medians[index]) : 'NO MEDIAN'}\t${JSON.stringify(glyph.medians[index])}`);
    });
    if (glyph.medians.length > sourceNames.length) {
        for (let index = sourceNames.length; index < glyph.medians.length; index += 1) {
            inspection.push(`${index}\tNO SOURCE\t${medianEvidence(glyph.medians[index])}\t${JSON.stringify(glyph.medians[index])}`);
        }
    }
}
if (inspectOnly) {
    const evidencePath = path.join(root, '../docs/reviews/20261201-trad-batch4-source-check.md');
    fs.writeFileSync(evidencePath, `${inspection.join('\n')}\n`);
    console.log(`已写入 ${inspectedRecords.length} 字 medians 核对材料：${evidencePath}`);
    process.exit(0);
}

if (records.map(record => record.character).join('') !== expectedCharacters) throw new Error('第四批顺序或字符集漂移');
const expectedReadingAdditions = '親議證轉單羅擊連調團價級離請際線滿視須醫費盡較僅選紅雖眾構節維敵陳興驗責營續';
if (Object.keys(readingAdditions).join('') !== expectedReadingAdditions) {
    throw new Error(`读音补齐范围必须恰好覆盖原 unresolved：${expectedReadingAdditions}`);
}
for (const record of records) {
    const { character, raw } = record;
    const rawNames = raw.split(',');
    const names = record.names.split(',');
    const glyphPath = path.join(glyphDirectory, `${character}.json`);
    const glyphBytes = fs.readFileSync(glyphPath);
    const glyph = JSON.parse(glyphBytes.toString('utf8'));
    const glyphSha256 = createHash('sha256').update(glyphBytes).digest('hex');
    const strokeCount = glyph.strokes.length;
    if (glyphSha256 !== checksums[`${character}.json`]) throw new Error(`${character}: 字形实际哈希与 checksums 不一致`);
    if (glyph.medians.length !== strokeCount) throw new Error(`${character}: strokes 与 medians 数量不一致`);
    const sourceResult = cnchar.stroke(character, 'order', 'name');
    const sourceNames = Array.isArray(sourceResult[0]) ? sourceResult[0] : sourceResult;
    if (sourceNames.join(',') !== raw) throw new Error(`${character}: cnchar 3.2.6 原始候选漂移`);
    if (rawNames.length !== strokeCount) throw new Error(`${character}: 来源与字形笔数不一致，禁止直接复用`);
    if (names.length !== strokeCount || names.some(name => !name || name.includes('|'))) throw new Error(`${character}: 裁定名称不完整`);
    for (let index = 0; index < strokeCount; index += 1) {
        const candidates = rawNames[index].split('|').map(normalize);
        const override = mediansOverrides[character]?.[index];
        if (override) {
            if (names[index] !== override) throw new Error(`${character}[${index}]: 未使用已核对的 medians 笔形`);
        } else if (!candidates.includes(names[index])) {
            throw new Error(`${character}[${index}]: ${names[index]} 不在来源候选或显式差异白名单中`);
        }
    }
    for (const name of new Set(names)) {
        if (!audioV1Names.has(name)) throw new Error(`${character}: v1 音频目录无法解析 ${name}`);
        const audio = audioV2Items.get(name);
        if (!audio) throw new Error(`${character}: v2 音频目录无法解析 ${name}`);
        const audioPath = path.join(root, 'public', audio.url.replace(/^\//, ''));
        if (!fs.existsSync(audioPath)) throw new Error(`${character}: ${name} 音频文件不存在`);
    }

    const overlay = {
        glyphSha256,
        strokeCount,
        strokeNames: names,
        strokeNameStatus: 'complete',
        strokeNameMeta: names.map((name, index) => ({
            index,
            raw: rawNames[index],
            normalized: name,
            decision: 'provisional',
            source: 'cnchar-trad-order',
            review: reviewId,
        })),
    };
    const file = `characters/${character.codePointAt(0).toString(16)}.json`;
    fs.writeFileSync(path.join(overlayDirectory, file), `${JSON.stringify(overlay, null, 2)}\n`);
    manifest.characters[character] = { file, strokeCount, glyphSha256, dataset: 'cnchar-trad-order' };
    console.log(`${character}: ${strokeCount} 笔，sha256=${glyphSha256}`);
}

manifest.version = '1.5.0';
fs.writeFileSync(manifestPath, `${JSON.stringify(manifest, null, 2)}\n`);
console.log(`已生成第四批 50 字覆盖层；manifest v${manifest.version}，共 ${Object.keys(manifest.characters).length} 字。`);

const readingsPath = path.join(root, 'src/web/character-readings-fallback.json');
const readings = JSON.parse(fs.readFileSync(readingsPath, 'utf8'));
for (const [character, candidates] of Object.entries(readingAdditions)) {
    readings.entries[character] = candidates.length === 1 ? candidates[0] : candidates;
    readings.entrySources[character] = 'moe-2021';
}
readings.version = '1.5.0';
fs.writeFileSync(readingsPath, `${JSON.stringify(readings, null, 2)}\n`);
console.log(`已补齐 ${Object.keys(readingAdditions).length} 字原 unresolved 读音；catalog v${readings.version}，共 ${Object.keys(readings.entries).length} 字。`);
