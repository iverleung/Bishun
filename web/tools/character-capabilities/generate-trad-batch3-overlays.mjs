#!/usr/bin/env node
// T-0015：可重放的第三批 40 字来源快照、medians 核对与稀疏覆盖层生成。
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
const reviewId = 'T-0015-cnchar-trad-3.2.6-medians-review';
const normalize = name => name.replace(/\d+$/, '');
const expectedCharacters = '頭見給兒聲員論義幾認變總結場計資區隊聽達強難設記類據邊規覺術領傳師讓識導爭運聯濟';
const records = [
    { character: '頭', raw: '横,竖,横折,横,点,撇,提,横,撇,竖,横折,横,横,横,撇,点', names: '横,竖,横折,横,点,撇,提,横,撇,竖,横折,横,横,横,撇,点' },
    { character: '見', raw: '竖,横折,横,横,横,撇,竖弯钩', names: '竖,横折,横,横,横,撇,竖弯钩' },
    { character: '給', raw: '撇折,撇折,点,点2,点,点,撇,捺,横,竖,横折,横', names: '撇折,撇折,点,点,点,点,撇,捺,横,竖,横折,横' },
    { character: '兒', raw: '撇,竖,横,横折,横,横,撇,竖弯钩', names: '撇,竖,横,横折,横,横,撇,竖弯钩' },
    { character: '聲', raw: '横,竖,横,横折,竖,横,撇,撇,横折折|横折弯,横撇|横钩,捺,横,竖,竖,横,横,横', names: '横,竖,横,横折,竖,横,撇,撇,横折弯,横撇,捺,横,竖,竖,横,横,横' },
    { character: '員', raw: '竖,横折,横,竖,横折,横,横,横,撇,点', names: '竖,横折,横,竖,横折,横,横,横,撇,点' },
    { character: '論', raw: '点,横,横,横,竖,横折,横,撇,捺,横,竖,横折钩,横,竖,竖', names: '点,横,横,横,竖,横折,横,撇,捺,横,竖,横折钩,横,竖,竖' },
    { character: '義', raw: '点,撇,横,横,竖,横,撇,横,竖钩,提,斜钩|卧钩,撇,点', names: '点,撇,横,横,竖,横,撇,横,竖钩,提,斜钩,撇,点' },
    { character: '幾', raw: '撇折,撇折,点,撇折,撇折,点,横,撇,点,斜钩|卧钩,撇,点', names: '撇折,撇折,点,撇折,撇折,点,横,撇,点,斜钩,撇,点' },
    { character: '認', raw: '点,横,横,横,竖,横折,横,横折钩,撇,点2,点2,斜钩|卧钩,点,点', names: '点,横,横,横,竖,横折,横,横折钩,撇,点,点,卧钩,点,点' },
    { character: '變', raw: '点,横,横,横,竖,横折,横,撇折,撇折,点,点2,点,点,撇折,撇折,点,点2,点,点,撇,横,撇,捺', names: '点,横,横,横,竖,横折,横,撇折,撇折,点,点,点,点,撇折,撇折,点,点,点,点,撇,横,撇,捺' },
    { character: '總', raw: '撇折,撇折,点,点2,点,点,撇,竖,横折,撇,横撇|横钩,点,横,点2,斜钩|卧钩,点,点', names: '撇折,撇折,点,点,点,点,撇,竖,横折,撇,横撇,点,横,点,卧钩,点,点' },
    { character: '結', raw: '撇折,撇折,点,点2,点,点,横,竖,横,竖,横折,横', names: '撇折,撇折,点,点,点,点,横,竖,横,竖,横折,横' },
    { character: '場', raw: '横,竖,提,竖,横折,横,横,横,撇,横折钩,撇,撇', names: '横,竖,提,竖,横折,横,横,横,撇,横折钩,撇,撇' },
    { character: '計', raw: '点,横,横,横,竖,横折,横,横,竖', names: '点,横,横,横,竖,横折,横,横,竖' },
    { character: '資', raw: '点,提,撇,横撇|横钩,撇,捺,竖,横折,横,横,横,撇,点', names: '点,提,撇,横撇,撇,捺,竖,横折,横,横,横,撇,点' },
    { character: '區', raw: '横,竖,横折,横,竖,横折,横,竖,横折,横,竖弯', names: '横,竖,横折,横,竖,横折,横,竖,横折,横,竖弯' },
    { character: '隊', raw: '横折折折钩|横撇弯钩,竖,点,撇,横,撇,弯钩,撇,撇,撇,捺', names: '横撇弯钩,竖,点,撇,横,撇,弯钩,撇,撇,撇,捺' },
    { character: '聽', raw: '横,竖,竖,横,横,横,横,横,竖,提,横,撇,竖,横折,竖,竖,横,横,点2,斜钩|卧钩,点,点', names: '横,竖,竖,横,横,横,横,横,竖,提,横,撇,竖,横折,竖,竖,横,横,点,卧钩,点,点' },
    { character: '達', raw: '横,竖,横,点,撇,横,横,横,竖,点,横折折撇,捺', names: '横,竖,横,点,撇,横,横,横,竖,点,横折折撇,捺' },
    { character: '強', raw: '横折,横,竖折折钩,撇折,点,竖,横折,横,竖,横,点', names: '横折,横,竖折折钩,撇折,点,竖,横折,横,竖,横,点' },
    { character: '難', raw: '横,竖,竖,横,竖,横折,横,横,横,撇,点,撇,竖,点,横,横,横,竖,横', names: '横,竖,竖,横,竖,横折,横,横,横,撇,点,撇,竖,点,横,横,横,竖,横' },
    { character: '設', raw: '点,横,横,横,竖,横折,横,撇,横折折|横折弯,横撇|横钩,捺', names: '点,横,横,横,竖,横折,横,撇,横折弯,横撇,捺' },
    { character: '記', raw: '点,横,横,横,竖,横折,横,横折,横,竖弯钩', names: '点,横,横,横,竖,横折,横,横折,横,竖弯钩' },
    { character: '類', raw: '点,撇,横,竖,撇,点,横,撇,点,点,横,撇,竖,横折,横,横,横,撇,点', names: '点,撇,横,竖,撇,点,横,撇,点,点,横,撇,竖,横折,横,横,横,撇,点' },
    { character: '據', raw: '横,竖钩,提,竖,横,横撇|横钩,撇,横,竖弯钩,横,撇,弯钩,撇,撇,撇,捺', names: '横,竖钩,提,竖,横,横撇,撇,横,竖弯钩,横,撇,弯钩,撇,撇,撇,捺' },
    { character: '邊', raw: '撇,竖,横折,横,横,横,点,点2,横撇|横钩,撇,点,点,横,横折钩,撇,点,横折折撇,捺', names: '撇,竖,横折,横,横,横,点,点,横钩,撇,点,点,横,横折钩,撇,点,横折折撇,捺' },
    { character: '規', raw: '横,横,撇,点,竖,横折,横,横,横,撇,竖弯钩', names: '横,横,撇,点,竖,横折,横,横,横,撇,竖弯钩' },
    { character: '覺', raw: '撇,竖,横,横,撇,点,撇,点,横折,横,横,点2,横撇|横钩,竖,横折,横,横,横,撇,竖弯钩', names: '撇,竖,横,横,撇,点,撇,点,横折,横,横,点,横钩,竖,横折,横,横,横,撇,竖弯钩' },
    { character: '術', raw: '撇,撇,竖,横,竖,撇,点,点,横,横,竖钩', names: '撇,撇,竖,横,竖,撇,点,点,横,横,竖钩' },
    { character: '領', raw: '撇,点,点,横撇|横钩,点,横,撇,竖,横折,横,横,横,撇,点', names: '撇,点,点,横撇,点,横,撇,竖,横折,横,横,横,撇,点' },
    { character: '傳', raw: '撇,竖,横,竖,横折,横,横,竖,横,点,横,竖钩,点', names: '撇,竖,横,竖,横折,横,横,竖,横,点,横,竖钩,点' },
    { character: '師', raw: '撇,竖,横折,横,横折,横,横,竖,横折钩,竖', names: '撇,竖,横折,横,横折,横,横,竖,横折钩,竖' },
    { character: '讓', raw: '点,横,横,横,竖,横折,横,点,横,竖,横折,横,竖,横折,横,横,横,竖,竖,横,撇,竖提,撇,捺', names: '点,横,横,横,竖,横折,横,点,横,竖,横折,横,竖,横折,横,横,横,竖,竖,横,撇,竖提,撇,捺' },
    { character: '識', raw: '点,横,横,横,竖,横折,横,点,横,点,撇,横,竖,横折,横,横,斜钩|卧钩,撇,点', names: '点,横,横,横,竖,横折,横,点,横,点,撇,横,竖,横折,横,横,斜钩,撇,点' },
    { character: '導', raw: '点,撇,横,撇,竖,横折,横,横,横,点,横折折撇,捺,横,竖钩,点', names: '点,撇,横,撇,竖,横折,横,横,横,点,横折折撇,捺,横,竖钩,点' },
    { character: '爭', raw: '撇,点,点,撇,横折,横,横,竖钩', names: '撇,点,点,撇,横折,横,横,竖钩' },
    { character: '運', raw: '点2,横撇|横钩,横,竖,横折,横,横,横,竖,点,横折折撇,捺', names: '点,横钩,横,竖,横折,横,横,横,竖,点,横折折撇,捺' },
    { character: '聯', raw: '横,竖,竖,横,横,提,撇折,撇折,点,撇折,撇折,点,竖提,撇,竖,竖,横', names: '横,竖,竖,横,横,提,撇折,撇折,点,撇折,撇折,点,竖提,撇,竖,竖,横' },
    { character: '濟', raw: '点,点,提,点,横,点,撇,竖,横折钩,撇,撇,竖提,捺,撇,竖,横,横', names: '点,点,提,点,横,点,撇,竖,横折钩,撇,撇,竖提,捺,撇,竖,横,横' },
];

// 无 | 候选若与当前 medians 不一致，只能在这里逐位登记，不能静默改名。
// 本批逐笔核对后没有非歧义名称冲突，只有数字后缀归一化及下述 | 裁定。
const mediansOverrides = {};
const readingAdditions = {
    頭: ['tóu'],
    見: ['jiàn', 'xiàn'],
    兒: ['ér'],
    聲: ['shēng'],
    員: ['yuán', 'yún', 'yùn'],
    義: ['yì'],
    幾: ['jī', 'jǐ'],
    認: ['rèn'],
    變: ['biàn'],
    總: ['zǒng'],
    結: ['jié', 'jiē'],
    場: ['chǎng', 'cháng'],
    計: ['jì'],
    資: ['zī'],
    區: ['qū', 'ōu'],
    隊: ['duì', 'zhuì'],
    聽: ['tīng', 'tìng'],
    達: ['dá', 'tà'],
    強: ['qiáng', 'qiǎng', 'jiàng'],
    設: ['shè'],
    記: ['jì'],
    類: ['lèi'],
    據: ['jù', 'jū'],
    規: ['guī'],
    覺: ['jué', 'jiào'],
    術: ['shù', 'zhú'],
    師: ['shī'],
    識: ['shí', 'zhì'],
    導: ['dǎo'],
    爭: ['zhēng'],
    運: ['yùn'],
    聯: ['lián'],
    濟: ['jì', 'jǐ'],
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
    const evidencePath = path.join(root, '../docs/reviews/20261201-trad-batch3-source-check.md');
    fs.writeFileSync(evidencePath, `${inspection.join('\n')}\n`);
    console.log(`已写入 ${inspectedRecords.length} 字 medians 核对材料：${evidencePath}`);
    process.exit(0);
}

if (records.map(record => record.character).join('') !== expectedCharacters) throw new Error('第三批顺序或字符集漂移');
const expectedReadingAdditions = '頭見兒聲員義幾認變總結場計資區隊聽達強設記類據規覺術師識導爭運聯濟';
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

    console.log(`\n${character}: glyph=${strokeCount}, sha256=${glyphSha256}`);
    names.forEach((name, index) => {
        console.log(`${index}\t${rawNames[index]}\t${name}\t${medianEvidence(glyph.medians[index])}`);
    });
}

manifest.version = '1.4.0';
fs.writeFileSync(manifestPath, `${JSON.stringify(manifest, null, 2)}\n`);
console.log(`\n已生成第三批 40 字覆盖层；manifest v${manifest.version}，共 ${Object.keys(manifest.characters).length} 字。`);

const readingsPath = path.join(root, 'src/web/character-readings-fallback.json');
const readings = JSON.parse(fs.readFileSync(readingsPath, 'utf8'));
for (const [character, candidates] of Object.entries(readingAdditions)) {
    const queued = queue.queue.find(item => item.character === character);
    if (!Object.hasOwn(readings.entries, character) && queued?.readingAvailability !== 'unresolved') {
        throw new Error(`${character}: 新增读音前必须确认原基线为 unresolved`);
    }
    readings.entries[character] = candidates.length === 1 ? candidates[0] : candidates;
    readings.entrySources[character] = 'moe-2021';
}
readings.version = '1.4.0';
fs.writeFileSync(readingsPath, `${JSON.stringify(readings, null, 2)}\n`);
console.log(`已补齐 ${Object.keys(readingAdditions).length} 字原 unresolved 读音；catalog v${readings.version}，共 ${Object.keys(readings.entries).length} 字。`);
