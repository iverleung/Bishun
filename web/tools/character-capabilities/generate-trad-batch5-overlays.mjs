#!/usr/bin/env node
// T-0017：可重放的第五批 60 字来源快照、medians 核对与稀疏覆盖层生成。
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
const reviewId = 'T-0017-cnchar-trad-3.2.6-medians-review';
const normalize = name => name.replace(/\d+$/, '');
const expectedCharacters = '講緊黃絕項紀舉殺訴細願錢網熱屬職樂剛獨彈錯試腦預陽繼傷險陸習勞環負樹層漢靜靈協勝階審堅媽劉讀壓銀買懷執亂幫歲優鐵稅陣腳頓';
const records = [
    { character: '講', raw: '点,横,横,横,竖,横折,横,横,横,竖,竖,横,竖,横折钩,竖,横,横', names: '点,横,横,横,竖,横折,横,横,横,竖,竖,横,竖,横折钩,横,竖,横' },
    { character: '緊', raw: '横,竖,横折,横,竖,竖弯,横撇|横钩,捺,撇折,撇折,点,竖钩,撇,点', names: '横,竖,横折,横,竖,竖弯,横撇,捺,撇折,撇折,点,竖钩,撇,点' },
    { character: '黃', raw: '横,竖,竖,横,横,竖,横折,横,竖,横,撇,点', names: '横,竖,竖,横,横,竖,横折,横,竖,横,撇,点' },
    { character: '絕', raw: '撇折,撇折,点,点2,点,点,横折钩,撇,横折,竖,横,竖弯钩', names: '撇折,撇折,点,点,点,点,横折钩,撇,横折,竖,横,竖弯钩' },
    { character: '項', raw: '横,竖,提,横,撇,竖,横折,横,横,横,撇,点', names: '横,竖,提,横,撇,竖,横折,横,横,横,撇,点' },
    { character: '紀', raw: '撇折,撇折,点,点2,点,点,横折,横,竖弯钩', names: '撇折,撇折,点,点,点,点,横折,横,竖弯钩' },
    { character: '舉', raw: '撇,竖,横,横,横,竖折撇|竖折折,竖,横折,横,横,横,撇,捺,横,横,竖', names: '撇,竖,横,横,横,竖折撇,竖,横折,横,横,横,撇,捺,横,横,竖' },
    { character: '殺', raw: '撇,点,横,竖钩,撇,点,撇,横折折|横折弯,横撇|横钩,捺', names: '撇,点,横,竖钩,撇,点,撇,横折弯,横撇,捺' },
    { character: '訴', raw: '点,横,横,横,竖,横折,横,撇,撇,横,竖,点', names: '点,横,横,横,竖,横折,横,撇,撇,横,竖,点' },
    { character: '細', raw: '撇折,撇折,点,点2,点,点,竖,横折,横,竖,横', names: '撇折,撇折,点,点,点,点,竖,横折,横,竖,横' },
    { character: '願', raw: '横,撇,撇,竖,横折,横,横,竖钩,撇,点,横,撇,竖,横折,横,横,横,撇,点', names: '横,撇,撇,竖,横折,横,横,竖钩,撇,点,横,撇,竖,横折,横,横,横,撇,点' },
    { character: '錢', raw: '撇,点,横,横,竖,点,撇,提,横,斜钩|卧钩,撇,点,横,斜钩|卧钩,撇,点', names: '撇,点,横,横,竖,点,撇,提,横,斜钩,撇,点,横,斜钩,撇,点' },
    { character: '網', raw: '撇折,撇折,点,点2,点,点,竖,横折钩,点,撇,横,点,横,竖弯', names: '撇折,撇折,点,点,点,点,竖,横折钩,点,撇,横,点,横,竖弯' },
    { character: '熱', raw: '横,竖,横,撇,点,横,竖,提,撇,横斜钩,点,点2,点,点,点', names: '横,竖,横,撇,点,横,竖,提,撇,横斜钩,点,点,点,点,点' },
    { character: '屬', raw: '横折,横,撇,竖,点,提,撇,点,竖,横折,竖,竖,横,撇,横折钩,竖,横折,横,竖,横,点', names: '横折,横,撇,竖,点,提,点,点,竖,横折,竖,竖,横,撇,横折钩,竖,横折,横,竖,横,点' },
    { character: '職', raw: '横,竖,竖,横,横,提,点,横,点,撇,横,竖,横折,横,横,斜钩|卧钩,撇,点', names: '横,竖,竖,横,横,提,点,横,点,撇,横,竖,横折,横,横,斜钩,撇,点' },
    { character: '樂', raw: '撇,竖,横折,横,横,撇折,撇折,点,撇折,撇折,点,横,竖,撇,捺', names: '撇,竖,横折,横,横,撇折,撇折,点,撇折,撇折,点,横,竖,撇,捺' },
    { character: '剛', raw: '竖,横折钩,点,撇,横,竖,竖弯,竖,竖,竖钩', names: '竖,横折钩,点,撇,横,竖,竖弯,竖,竖,竖钩' },
    { character: '獨', raw: '撇,弯钩,撇,竖,横折,竖,竖,横,撇,横折钩,竖,横折,横,竖,横,点', names: '撇,弯钩,撇,竖,横折,竖,竖,横,撇,横折钩,竖,横折,横,竖,横,点' },
    { character: '彈', raw: '横折,横,竖折折钩,竖,横折,横,竖,横折,横,竖,横折,横,横,横,竖', names: '横折,横,竖折折钩,竖,横折,横,竖,横折,横,竖,横折,横,横,横,竖' },
    { character: '錯', raw: '撇,点,横,横,竖,点,撇,提,横,竖,竖,横,竖,横折,横,横', names: '撇,点,横,横,竖,点,撇,提,横,竖,竖,横,竖,横折,横,横' },
    { character: '試', raw: '点,横,横,横,竖,横折,横,横,横,竖,提,斜钩|卧钩,点', names: '点,横,横,横,竖,横折,横,横,横,竖,提,斜钩,点' },
    { character: '腦', raw: '撇,横折钩,横,横,撇点,撇点,撇点,撇,竖,横折,撇,点,横', names: '撇,横折钩,横,横,撇点,撇点,撇点,撇,竖,横折,撇,点,横' },
    { character: '預', raw: '横撇|横钩,点,横撇|横钩,竖钩,横,撇,竖,横折,横,横,横,撇,点', names: '横撇,点,横撇,竖钩,横,撇,竖,横折,横,横,横,撇,点' },
    { character: '陽', raw: '横折折折钩|横撇弯钩,竖,竖,横折,横,横,横,撇,横折钩,撇,撇', names: '横撇弯钩,竖,竖,横折,横,横,横,撇,横折钩,撇,撇' },
    { character: '繼', raw: '撇折,撇折,点,点2,点,点,撇折,撇折,点,撇折,撇折,点,横,撇折,撇折,点,撇折,撇折,点,竖弯', names: '撇折,撇折,点,点,点,点,撇折,撇折,点,撇折,撇折,点,横,撇折,撇折,点,撇折,撇折,点,竖弯' },
    { character: '傷', raw: '撇,竖,撇,横,竖,横折,横,横,横,撇,横折钩,撇,撇', names: '撇,竖,撇,横,竖,横折,横,横,横,撇,横折钩,撇,撇' },
    { character: '險', raw: '横折折折钩|横撇弯钩,竖,撇,捺,横,竖,横折,横,竖,横折,横,撇,点,撇,点', names: '横撇弯钩,竖,撇,捺,横,竖,横折,横,竖,横折,横,撇,点,撇,点' },
    { character: '陸', raw: '横折折折钩|横撇弯钩,竖,横,竖,横,撇,点,横,竖,横', names: '横撇弯钩,竖,横,竖,横,撇,点,横,竖,横' },
    { character: '習', raw: '横折,点,提,横折,点,提,撇,竖,横折,横,横', names: '横折,点,提,横折,点,提,撇,竖,横折,横,横' },
    { character: '勞', raw: '点2,撇,撇,点,点2,撇,撇,点,点2,横撇|横钩,横折钩,撇', names: '点,撇,撇,点,点,撇,撇,点,点,横钩,横折钩,撇' },
    { character: '環', raw: '横,横,竖,提,竖,横折,竖,竖,横,横,竖,横折,横,撇,竖提,撇,捺', names: '横,横,竖,提,竖,横折,竖,竖,横,横,竖,横折,横,撇,竖提,撇,捺' },
    { character: '負', raw: '撇,横撇|横钩,竖,横折,横,横,横,撇,点', names: '撇,横撇,竖,横折,横,横,横,撇,点' },
    { character: '樹', raw: '横,竖,撇,点,横,竖,横,竖,横折,横,点,撇,提,横,竖钩,点', names: '横,竖,撇,点,横,竖,横,竖,横折,横,点,撇,提,横,竖钩,点' },
    { character: '層', raw: '横折,横,撇,点,撇,竖,横折,竖,点,撇,横,竖,横折,横,横', names: '横折,横,撇,点,撇,竖,横折,竖,点,撇,横,竖,横折,横,横' },
    { character: '漢', raw: '点,点,提,横,竖,竖,横,竖,横折,横,横,横,撇,捺', names: '点,点,提,横,竖,竖,横,竖,横折,横,横,横,撇,捺' },
    { character: '靜', raw: '横,横,竖,横,竖,横折钩,横,横,撇,点,点,撇,横折,横,横,竖钩', names: '横,横,竖,横,竖,横折钩,横,横,撇,点,点,撇,横折,横,横,竖钩' },
    { character: '靈', raw: '横,点2,横撇|横钩,竖,点,点,点,点,竖,横折,横,竖,横折,横,竖,横折,横,横,竖,撇,点,撇,点,横', names: '横,点,横钩,竖,点,点,点,点,竖,横折,横,竖,横折,横,竖,横折,横,横,竖,撇,点,撇,点,横' },
    { character: '協', raw: '横,竖,横折钩,撇,横折钩,撇,横折钩,撇', names: '横,竖,横折钩,撇,横折钩,撇,横折钩,撇' },
    { character: '勝', raw: '撇,横折钩,横,横,点,撇,横,横,撇,捺,横折钩,撇', names: '撇,横折钩,横,横,点,撇,横,横,撇,捺,横折钩,撇' },
    { character: '階', raw: '横折折折钩|横撇弯钩,竖,横,竖提,撇,竖弯钩,撇,竖,横折,横,横', names: '横撇弯钩,竖,横,竖提,撇,竖弯钩,撇,竖,横折,横,横' },
    { character: '審', raw: '点,点2,横撇|横钩,撇,点,撇,横,竖,撇,捺,竖,横折,横,竖,横', names: '点,点,横钩,撇,点,撇,横,竖,撇,捺,竖,横折,横,竖,横' },
    { character: '堅', raw: '横,竖,横折,横,竖,竖弯,横撇|横钩,捺,横,竖,横', names: '横,竖,横折,横,竖,竖弯,横撇,捺,横,竖,横' },
    { character: '媽', raw: '撇点,撇,横,横,竖,横,横,竖,横折钩,点2,点,点,点', names: '撇点,撇,横,横,竖,横,横,竖,横折钩,点,点,点,点' },
    { character: '劉', raw: '撇,竖提,点,横折钩,撇,撇,点,横,横,竖,点,撇,提,竖,竖钩', names: '撇,竖提,点,横折钩,撇,撇,点,横,横,竖,点,撇,提,竖,竖钩' },
    { character: '讀', raw: '点,横,横,横,竖,横折,横,横,竖,横,竖,横折,竖,竖,横,竖,横折,横,横,横,撇,点', names: '点,横,横,横,竖,横折,横,横,竖,横,竖,横折,竖,竖,横,竖,横折,横,横,横,撇,点' },
    { character: '壓', raw: '横,撇,竖,横折,横,横,竖,横折钩,横,横,横,撇,捺,点,横,竖,横', names: '横,撇,竖,横折,横,横,竖,横折钩,横,横,横,撇,捺,点,横,竖,横' },
    { character: '銀', raw: '撇,点,横,横,竖,点,撇,提,横折,横,横,竖提,撇,捺', names: '撇,点,横,横,竖,点,撇,提,横折,横,横,竖提,撇,捺' },
    { character: '買', raw: '竖,横折,竖,竖,横,竖,横折,横,横,横,撇,点', names: '竖,横折,竖,竖,横,竖,横折,横,横,横,撇,点' },
    { character: '懷', raw: '点2,点,竖,点,横,竖,横折,竖,竖,横,竖,点,提,撇,点,撇,竖提,撇,捺', names: '点,点,竖,点,横,竖,横折,竖,竖,横,竖,点,提,撇,点,撇,竖提,撇,捺' },
    { character: '執', raw: '横,竖,横,点,撇,横,横,竖,撇,横斜钩,点', names: '横,竖,横,点,撇,横,横,竖,撇,横斜钩,点' },
    { character: '亂', raw: '撇,点,点,撇,横撇|横钩,点,竖,横折钩,撇折,点,横撇|横钩,点,竖弯钩', names: '撇,点,点,撇,横撇,点,竖,横折钩,撇折,点,横撇,点,竖弯钩' },
    { character: '幫', raw: '横,竖,横,横,竖,提,横,竖钩,点,撇,竖,横折,横,横,竖,横折钩,竖', names: '横,竖,横,横,竖,提,横,竖钩,点,撇,竖,横折,横,横,竖,横折钩,竖' },
    { character: '歲', raw: '竖,横,竖,横,横,撇,横,竖,撇,撇,斜钩|卧钩,撇,点', names: '竖,横,竖,横,横,撇,横,竖,撇,撇,斜钩,撇,点' },
    { character: '優', raw: '撇,竖,横,撇,竖,横折,横,横,点2,横撇|横钩,点2,斜钩|卧钩,点,点,撇,横撇|横钩,捺', names: '撇,竖,横,撇,竖,横折,横,横,点,横钩,点,卧钩,点,点,撇,横撇,捺' },
    { character: '鐵', raw: '撇,点,横,横,竖,点,撇,提,横,竖,横,竖,横折,横,横,横,竖,提,斜钩|卧钩,撇,点', names: '撇,点,横,横,竖,点,撇,提,横,竖,横,竖,横折,横,横,横,竖,提,斜钩,撇,点' },
    { character: '稅', raw: '撇,横,竖,撇,点,撇,捺,竖,横折,横,撇,竖弯钩', names: '撇,横,竖,撇,点,点,撇,竖,横折,横,撇,竖弯钩' },
    { character: '陣', raw: '横折折折钩|横撇弯钩,竖,横,竖,横折,横,横,横,竖', names: '横撇弯钩,竖,横,竖,横折,横,横,横,竖' },
    { character: '腳', raw: '撇,横折钩,横,横,撇,点,撇,点,竖,横折,横,横折钩,竖', names: '撇,横折钩,横,横,撇,点,撇,点,竖,横折,横,横折钩,竖' },
    { character: '頓', raw: '横,竖弯,竖,竖提,横,撇,竖,横折,横,横,横,撇,点', names: '横,竖弯,竖,竖提,横,撇,竖,横折,横,横,横,撇,点' },
];

// 无 | 候选若与当前 medians 不一致，只能在这里逐位登记，不能静默改名。
const mediansOverrides = {
    講: { 14: '横', 15: '竖' },
    屬: { 6: '点' },
    稅: { 5: '点', 6: '撇' },
};
const readingAdditions = {
    講: ['jiǎng'],
    緊: ['jǐn'],
    黃: ['huáng'],
    絕: ['jué'],
    項: ['xiàng'],
    紀: ['jì', 'jǐ'],
    舉: ['jǔ'],
    訴: ['sù'],
    細: ['xì'],
    願: ['yuàn'],
    錢: ['qián'],
    屬: ['shǔ', 'zhǔ'],
    職: ['zhí'],
    樂: ['lè', 'yuè', 'yào', 'lào'],
    獨: ['dú'],
    彈: ['dàn', 'tán'],
    錯: ['cuò'],
    試: ['shì'],
    預: ['yù'],
    陽: ['yáng'],
    繼: ['jì'],
    險: ['xiǎn'],
    陸: ['lù', 'liù'],
    習: ['xí'],
    勞: ['láo', 'lào'],
    環: ['huán'],
    負: ['fù'],
    樹: ['shù'],
    漢: ['hàn'],
    靜: ['jìng'],
    靈: ['líng'],
    階: ['jiē'],
    審: ['shěn'],
    堅: ['jiān'],
    讀: ['dú', 'dòu'],
    壓: ['yā', 'yà'],
    銀: ['yín'],
    執: ['zhí'],
    鐵: ['tiě'],
    陣: ['zhèn'],
    腳: ['jiǎo', 'jué'],
    頓: ['dùn', 'dú'],
};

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

const queue = JSON.parse(fs.readFileSync(path.join(root, '../docs/验收记录/trad-stroke-review-queue.json'), 'utf8'));
const inspectOnly = records.some(record => record.raw == null || record.names == null) || process.argv.includes('--inspect');
const requested = process.argv.slice(2).filter(argument => !argument.startsWith('--')).join('');
const inspectedRecords = requested ? records.filter(record => requested.includes(record.character)) : records;
const inspection = [];
for (const record of inspectedRecords) {
    const { character } = record;
    const glyph = JSON.parse(fs.readFileSync(path.join(glyphDirectory, `${character}.json`), 'utf8'));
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
    const evidencePath = path.join(root, '../docs/reviews/20261201-trad-batch5-source-check.md');
    fs.writeFileSync(evidencePath, `${inspection.join('\n')}\n`);
    console.log(`已写入 ${inspectedRecords.length} 字 medians 核对材料：${evidencePath}`);
    process.exit(0);
}

if (records.map(record => record.character).join('') !== expectedCharacters) throw new Error('第五批顺序或字符集漂移');
const expectedReadingAdditions = '講緊黃絕項紀舉訴細願錢屬職樂獨彈錯試預陽繼險陸習勞環負樹漢靜靈階審堅讀壓銀執鐵陣腳頓';
if (Object.keys(readingAdditions).join('') !== expectedReadingAdditions) {
    throw new Error(`读音补齐范围必须恰好覆盖原 unresolved：${expectedReadingAdditions}`);
}
const checksums = JSON.parse(fs.readFileSync(path.join(glyphDirectory, 'checksums.json'), 'utf8'));
const audioV1 = JSON.parse(fs.readFileSync(path.join(root, '../data/resources/stroke-audio-catalog.json'), 'utf8'));
const audioV2 = JSON.parse(fs.readFileSync(path.join(root, '../data/resources/stroke-audio-v2-catalog.json'), 'utf8'));
const audioV1Names = new Set(audioV1.items.map(item => item.text));
const audioV2Items = new Map(audioV2.items.map(item => [item.text, item]));
const manifestPath = path.join(overlayDirectory, 'manifest.json');
const manifest = JSON.parse(fs.readFileSync(manifestPath, 'utf8'));
for (const record of records) {
    const { character, raw } = record;
    const rawNames = raw.split(',');
    const names = record.names.split(',');
    const glyphBytes = fs.readFileSync(path.join(glyphDirectory, `${character}.json`));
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
manifest.version = '1.6.0';
fs.writeFileSync(manifestPath, `${JSON.stringify(manifest, null, 2)}\n`);
console.log(`已生成第五批 60 字覆盖层；manifest v${manifest.version}，共 ${Object.keys(manifest.characters).length} 字。`);
const readingsPath = path.join(root, 'src/web/character-readings-fallback.json');
const readings = JSON.parse(fs.readFileSync(readingsPath, 'utf8'));
for (const [character, candidates] of Object.entries(readingAdditions)) {
    readings.entries[character] = candidates.length === 1 ? candidates[0] : candidates;
    readings.entrySources[character] = 'moe-2021';
}
readings.version = '1.6.0';
fs.writeFileSync(readingsPath, `${JSON.stringify(readings, null, 2)}\n`);
console.log(`已补齐 ${Object.keys(readingAdditions).length} 字原 unresolved 读音；catalog v${readings.version}，共 ${Object.keys(readings.entries).length} 字。`);
