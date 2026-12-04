#!/usr/bin/env node
// T-0018：可重放的第六批 76 字来源快照、medians 核对与稀疏覆盖层生成。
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
const reviewId = 'T-0018-cnchar-trad-3.2.6-medians-review';
const normalize = name => name.replace(/\d+$/, '');
const expectedCharacters = '島戶評寶釋顧貨歐聞壞討麗監臨艦雜灣減測敗劍漸貴槍樓縣畫遺謝魯慮銷鐘詩趕劇損錄鄉歸飯額順輸搖脫補謂療澤滅鮮詞聖擇尋廠奧載宮陰園謀孫頂鎮練爺館礎寧紙諸訓絲戲';
// 含 | 的每一位都由 Owner 对照当前 medians 显式择定。
const ambiguityDecisions = {
    寶: { 2: '横钩' },
    歐: { 12: '横撇' },
    減: { 9: '斜钩' },
    魯: { 1: '横撇' },
    慮: { 2: '横钩', 12: '卧钩' },
    劇: { 2: '横钩' },
    錄: { 9: '横撇' },
    鄉: { 9: '横撇弯钩' },
    歸: { 14: '横钩' },
    飯: { 10: '横撇' },
    額: { 2: '横钩', 4: '横撇' },
    搖: { 4: '横撇' },
    補: { 1: '横撇' },
    滅: { 10: '斜钩' },
    鮮: { 1: '横撇' },
    載: { 10: '斜钩' },
    宮: { 2: '横钩' },
    陰: { 0: '横撇弯钩', 5: '横撇' },
    孫: { 0: '横撇' },
    爺: { 10: '横撇弯钩' },
    館: { 10: '横钩' },
    礎: { 13: '横钩' },
    寧: { 2: '横钩', 4: '卧钩' },
    紙: { 9: '斜钩' },
    戲: { 2: '横钩', 14: '斜钩' },
};

// 无 | 候选若与当前 medians 不一致，只能在这里逐位登记，不能静默改名。
const mediansOverrides = {
    戶: { 0: '点', 1: '横折', 2: '横', 3: '撇' },
    聞: { 0: '竖', 1: '横折', 3: '横' },
    劍: { 1: '捺' },
    縣: { 5: '竖提' },
    飯: { 8: '横' },
    脫: { 4: '点', 5: '撇' },
    鎮: { 8: '竖弯钩', 9: '撇', 15: '竖折' },
};

// 固定 cnchar-trad@3.2.6 原始候选，格式为“字:逐位候选”。
const rawSnapshots = `島:撇,竖,横折,横,横,横,横折钩,竖,竖弯,竖
戶:撇,撇,横折,横
評:点,横,横,横,竖,横折,横,横,点,撇,横,竖
寶:点,点2,横撇|横钩,横,横,竖,提,撇,横,横,竖,竖弯,竖,竖,横折,横,横,横,撇,点
釋:撇,点,撇,横,竖,撇,点,竖,横折,竖,竖,横,横,竖,横,点,撇,横,横,竖
顧:点,横折,横,撇,撇,竖,点,横,横,横,竖,横,横,撇,竖,横折,横,横,横,撇,点
貨:撇,竖,撇,竖弯钩,竖,横折,横,横,横,撇,点
歐:横,竖,横折,横,竖,横折,横,竖,横折,横,竖弯,撇,横撇|横钩,撇,捺
聞:横折,横,横,竖,竖,横折钩,横,横,横,竖,竖,横,横,横
壞:横,竖,提,点,横,竖,横折,竖,竖,横,竖,点,提,撇,点,撇,竖提,撇,捺
討:点,横,横,横,竖,横折,横,横,竖钩,点
麗:横,竖,横折,点,横,竖,横折,点,点,横,撇,横折,竖,竖,横,横,竖提,撇,竖弯钩
監:横,竖,横折,横,竖,竖弯,撇,横,点,竖,横折,竖,竖,横
臨:横,竖,横折,横,竖,竖弯,撇,横,竖,横折,横,竖,横折,横,竖,横折,横
艦:撇,撇,横折钩,点,横,点,横,竖,横折,横,竖,竖弯,撇,横,点,竖,横折,竖,竖,横
雜:点,横,撇,点,撇,点,横,竖钩,撇,点,撇,竖,点,横,横,横,竖,横
灣:点,点,提,点,横,横,横,竖,横折,横,撇折,撇折,点,点2,点,点,撇折,撇折,点,点2,点,点,横折,横,竖折折钩
減:点,点,提,横,撇,横,竖,横折,横,斜钩|卧钩,撇,点
測:点,点,提,竖,横折,横,横,横,撇,点,竖,竖钩
敗:竖,横折,横,横,横,撇,点,撇,横,撇,捺
劍:撇,点,横,竖,横折,横,竖,横折,横,撇,点,撇,点,竖,竖钩
漸:点,点,提,横,竖,横折,横,横,横,竖,撇,撇,横,竖
貴:竖,横折,横,竖,横,竖,横折,横,横,横,撇,点
槍:横,竖,撇,点,撇,捺,点,横折,横,横,撇,竖,横折,横
樓:横,竖,撇,点,竖,横折,横,横,竖,横折,横,竖,撇点,撇,横
縣:竖,横折,横,横,横,横,竖钩,撇,点,撇,撇折,撇折,点,竖钩,撇,点
畫:横折,横,横,横,竖,横,竖,横折,横,竖,横,横
遺:竖,横折,横,竖,横,竖,横折,横,横,横,撇,点,点,横折折撇,捺
謝:点,横,横,横,竖,横折,横,撇,竖,横折钩,横,横,横,撇,横,竖钩,点
魯:撇,横撇|横钩,竖,横折,横,竖,横,点2,点,点,点,竖,横折,横,横
慮:竖,横,横撇|横钩,撇,横,竖弯钩,竖,横折,横,竖,横,点2,斜钩|卧钩,点,点
銷:撇,点,横,横,竖,点,撇,提,竖,点,撇,竖,横折钩,横,横
鐘:撇,点,横,横,竖,点,撇,提,点,横,点,撇,横,竖,横折,横,横,竖,横,横
詩:点,横,横,横,竖,横折,横,横,竖,横,横,竖钩,点
趕:横,竖,横,竖,横,撇,捺,竖,横折,横,横,横,横,竖
劇:竖,横,横撇|横钩,撇,横,竖弯钩,横,撇,弯钩,撇,撇,撇,点,竖,竖钩
損:横,竖钩,提,竖,横折,横,竖,横折,横,横,横,撇,点
錄:撇,点,横,横,竖,点,撇,提,撇折,横撇|横钩,横,竖钩,点,提,撇,捺
鄉:撇折,撇折,撇,点,横折,横,横,竖提,点,横折折折钩|横撇弯钩,竖
歸:撇,竖,横折,横,横折,横,竖,横,竖,提,横折,横,横,点2,横撇|横钩,竖,横折钩,竖
飯:撇,点,点,横折,横,横,竖提,点,撇,撇,横撇|横钩,捺
額:点,点2,横撇|横钩,撇,横撇|横钩,点,竖,横折,横,横,撇,竖,横折,横,横,横,撇,点
順:撇,竖,竖,横,撇,竖,横折,横,横,横,撇,点
輸:横,竖,横折,横,横,横,竖,撇,捺,横,竖,横折钩,横,横,竖,竖钩
搖:横,竖钩,提,撇,横撇|横钩,点,点,撇,横,横,竖,竖弯,竖
脫:撇,横折钩,横,横,撇,捺,竖,横折,横,撇,竖弯钩
補:点,横撇|横钩,竖,撇,点,横,竖,横折钩,横,横,竖,点
謂:点,横,横,横,竖,横折,横,竖,横折,横,竖,横,竖,横折钩,横,横
療:点,横,撇,点,提,横,撇,捺,点,撇,竖,横折,横,横,竖钩,撇,点
澤:点,点,提,竖,横折,竖,竖,横,横,竖,横,点,撇,横,横,竖
滅:点,点,提,横,撇,横,点2,撇,撇,点,斜钩|卧钩,撇,点
鮮:撇,横撇|横钩,竖,横折,横,竖,横,点2,点,点,点,点,撇,横,横,横,竖
詞:点,横,横,横,竖,横折,横,横折钩,横,竖,横折,横
聖:横,竖,竖,横,横,提,竖,横折,横,横,横,竖,横
擇:横,竖钩,提,竖,横折,竖,竖,横,横,竖,横,点,撇,横,横,竖
尋:横折,横,横,横,竖,提,竖,横折,横,横,竖钩,点
廠:点,横,撇,竖,点,撇,竖,横折钩,竖,横折,横,撇,横,撇,捺
奧:撇,竖,横折,撇,点,撇,横,竖,撇,点,横,撇,捺
載:横,竖,横,横,竖,横折,横,横,横,竖,斜钩|卧钩,撇,点
宮:点,点2,横撇|横钩,竖,横折,横,撇,竖,横折,横
陰:横折折折钩|横撇弯钩,竖,撇,捺,点,横撇|横钩,横,横,撇折,点
園:竖,横折,横,竖,横,竖,横折,横,撇,竖,撇,点,横
謀:点,横,横,横,竖,横折,横,横,竖,竖,横,横,横,竖,撇,捺
孫:横撇|横钩,竖钩,提,撇,撇折,撇折,点,竖钩,撇,点
頂:横,竖钩,横,撇,竖,横折,横,横,横,撇,点
鎮:撇,点,横,横,竖,点,撇,提,横,竖,竖,横折,横,横,横,横,撇,点
練:撇折,撇折,点,点2,点,点,横,竖,横折,点,撇,横,竖,撇,捺
爺:撇,点,撇,捺,横,竖,竖,横,横,提,横折折折钩|横撇弯钩,竖
館:撇,点,点,横折,横,横,竖提,点,点,点2,横撇|横钩,竖,横折,横,横折,横
礎:横,撇,竖,横折,横,横,竖,撇,点,横,竖,撇,捺,横撇|横钩,竖,横,撇,捺
寧:点,点2,横撇|横钩,点2,斜钩|卧钩,点,点,竖,横折,竖,竖,横,横,竖钩
紙:撇折,撇折,点,点2,点,点,撇,竖提,横,斜钩|卧钩
諸:点,横,横,横,竖,横折,横,横,竖,横,撇,竖,横折,横,横
訓:点,横,横,横,竖,横折,横,撇,竖,竖
絲:撇折,撇折,点,点2,点,点,撇折,撇折,点,竖钩,撇,点
戲:竖,横,横撇|横钩,撇,横,竖弯钩,横,竖,横折,横,点,撇,提,横,斜钩|卧钩,撇,点`;

const records = rawSnapshots.split('\n').map(line => {
    const separator = line.indexOf(':');
    const character = line.slice(0, separator);
    const raw = line.slice(separator + 1);
    const names = raw.split(',').map((rawName, index) => {
        const decision = ambiguityDecisions[character]?.[index];
        const override = mediansOverrides[character]?.[index];
        if (rawName.includes('|')) {
            if (!decision) throw new Error(`${character}[${index}]: 歧义候选缺少显式裁定`);
            if (override) throw new Error(`${character}[${index}]: 歧义裁定与差异白名单重复`);
            return decision;
        }
        if (decision) throw new Error(`${character}[${index}]: 非歧义候选不得使用歧义裁定`);
        return override ?? normalize(rawName);
    }).join(',');
    return { character, raw, names };
});
const readingAdditions = {
    戶: ['hù'],
    評: ['píng'],
    寶: ['bǎo'],
    釋: ['shì'],
    顧: ['gù'],
    貨: ['huò'],
    歐: ['ōu'],
    聞: ['wén'],
    麗: ['lì', 'lí'],
    監: ['jiān', 'jiàn'],
    臨: ['lín'],
    艦: ['jiàn'],
    灣: ['wān'],
    減: ['jiǎn'],
    測: ['cè'],
    劍: ['jiàn'],
    漸: ['jiàn', 'jiān'],
    貴: ['guì'],
    槍: ['qiāng'],
    樓: ['lóu'],
    縣: ['xiàn', 'xuán'],
    畫: ['huà'],
    謝: ['xiè'],
    魯: ['lǔ'],
    慮: ['lǜ'],
    銷: ['xiāo'],
    鐘: ['zhōng'],
    詩: ['shī'],
    趕: ['gǎn'],
    劇: ['jù'],
    錄: ['lù'],
    鄉: ['xiāng'],
    歸: ['guī'],
    飯: ['fàn'],
    額: ['é'],
    輸: ['shū'],
    搖: ['yáo'],
    脫: ['tuō'],
    謂: ['wèi'],
    療: ['liáo'],
    澤: ['zé', 'shì'],
    鮮: ['xiān', 'xiǎn'],
    詞: ['cí'],
    聖: ['shèng'],
    宮: ['gōng'],
    陰: ['yīn'],
    園: ['yuán'],
    孫: ['sūn', 'xùn'],
    鎮: ['zhèn'],
    練: ['liàn'],
    礎: ['chǔ'],
    紙: ['zhǐ'],
    諸: ['zhū'],
    訓: ['xùn'],
    絲: ['sī'],
    戲: ['xì', 'hū'],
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
    const evidencePath = path.join(root, '../docs/reviews/20261201-trad-batch6-source-check.md');
    fs.writeFileSync(evidencePath, `${inspection.join('\n')}\n`);
    console.log(`已写入 ${inspectedRecords.length} 字 medians 核对材料：${evidencePath}`);
    process.exit(0);
}

if (records.map(record => record.character).join('') !== expectedCharacters) throw new Error('第六批顺序或字符集漂移');
const expectedReadingAdditions = '戶評寶釋顧貨歐聞麗監臨艦灣減測劍漸貴槍樓縣畫謝魯慮銷鐘詩趕劇錄鄉歸飯額輸搖脫謂療澤鮮詞聖宮陰園孫鎮練礎紙諸訓絲戲';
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
manifest.version = '1.7.0';
fs.writeFileSync(manifestPath, `${JSON.stringify(manifest, null, 2)}\n`);
console.log(`已生成第六批 76 字覆盖层；manifest v${manifest.version}，共 ${Object.keys(manifest.characters).length} 字。`);
const readingsPath = path.join(root, 'src/web/character-readings-fallback.json');
const readings = JSON.parse(fs.readFileSync(readingsPath, 'utf8'));
for (const [character, candidates] of Object.entries(readingAdditions)) {
    readings.entries[character] = candidates.length === 1 ? candidates[0] : candidates;
    readings.entrySources[character] = 'moe-2021';
}
readings.version = '1.7.0';
fs.writeFileSync(readingsPath, `${JSON.stringify(readings, null, 2)}\n`);
console.log(`已补齐 ${Object.keys(readingAdditions).length} 字原 unresolved 读音；catalog v${readings.version}，共 ${Object.keys(readings.entries).length} 字。`);

const glyphs = new Map(records.map(record => [record.character, JSON.parse(fs.readFileSync(path.join(glyphDirectory, `${record.character}.json`), 'utf8'))]));
const strokeTotal = records.reduce((total, record) => total + record.names.split(',').length, 0);
const ambiguous = [];
const differences = [];
const numeric = [];
for (const record of records) {
    const rawNames = record.raw.split(',');
    const names = record.names.split(',');
    for (let index = 0; index < rawNames.length; index += 1) {
        const evidence = medianEvidence(glyphs.get(record.character).medians[index]);
        if (rawNames[index].includes('|')) ambiguous.push({ character: record.character, index, raw: rawNames[index], name: names[index], evidence });
        if (mediansOverrides[record.character]?.[index]) differences.push({ character: record.character, index, raw: rawNames[index], name: names[index], evidence });
        if (/\d+$/.test(rawNames[index])) numeric.push(`${record.character}[${index}]`);
    }
}
const lines = [
    '# T-0018 繁体第六批 76 字笔画来源与 medians 核验（2026-12-01）',
    '',
    `Owner：Claude Code。范围：\`${Array.from(expectedCharacters).join(' ')}\`。`,
    '',
    '## 1. 数据源、版本与方法',
    '',
    '- 名称候选：本机 `cnchar-trad@3.2.6` 配合 `cnchar@3.2.6`、`cnchar-order@3.2.6`，许可证 MIT（E2，包元数据与项目既有来源记录）。',
    `- 对齐真值：\`public/characters/2.0.1/<char>.json\` 当前文件；以 \`strokes.length\`、\`medians.length\`、逐笔完整坐标和原始字节 SHA-256 为准（E1）。76 字字典与字形均为相同笔数，覆盖层共 **${strokeTotal} 笔**；这 76 字原基线均无名称，所以全库已命名位置也净增 **${strokeTotal}**。`,
    '- 可重放脚本：`tools/character-capabilities/generate-trad-batch6-overlays.mjs`。脚本固定原始候选及全部歧义裁定，逐笔核对零基索引、起终点、折点和相邻点方向；坐标 x 增为右，y 增为上。',
    `- 含 \`|\` 的 **${new Set(ambiguous.map(item => item.character)).size} 字、${ambiguous.length} 个位置**逐位裁定，见第 3 节。无 \`|\` 候选与当前轨迹不同的 **${new Set(differences.map(item => item.character)).size} 字、${differences.length} 个位置**列入第 4 节及脚本 \`mediansOverrides\` 白名单（E1）。`,
    `- 数字后缀归一化共 **${numeric.length} 处**：${numeric.map(value => `\`${value}\``).join('、')}；均保留 raw，输出归一化名称。`,
    '- 所有最终名称同时存在于 v1/v2 笔画音频目录，v2 文件存在（E1）；音频仍为 `pending-listening`，本任务未做听审。',
    '- 逐字文件与 manifest 均绑定当前 `glyphSha256`、`strokeCount`、`cnchar-trad-order` 数据集，meta 全为 `decision=provisional`。`complete` 只表示每笔有名称，不表示教学审核通过。',
    '',
    '## 2. 逐字最终名称与核对结论',
    '',
    '下表索引均从 0 开始；每一位置已与同索引 medians 核对。“逐位一致”不包含第 3、4 节另列的歧义、显式差异及数字后缀归一化。',
    '',
    '| 字 | 笔数 | 来源 | 最终名称（零基顺序） | medians 核对结论 |',
    '|---|---:|---|---|---|',
];
for (const record of records) {
    const names = record.names.split(',');
    const notes = ['逐笔与同索引 medians 对齐'];
    if (ambiguityDecisions[record.character]) notes.push(`歧义 ${Object.keys(ambiguityDecisions[record.character]).join('/')} 见第 3 节`);
    if (mediansOverrides[record.character]) notes.push(`差异 ${Object.keys(mediansOverrides[record.character]).join('/')} 见第 4 节`);
    const numericIndices = record.raw.split(',').flatMap((raw, index) => /\d+$/.test(raw) ? [index] : []);
    if (numericIndices.length) notes.push(`${numericIndices.join('/')} 保留数字后缀 raw`);
    lines.push(`| ${record.character} | ${names.length} | cnchar-trad-order 3.2.6 + medians | ${names.join('、')} | ${notes.join('；')}。 |`);
}
lines.push(
    '',
    `## 3. 含 \`|\` 的 ${new Set(ambiguous.map(item => item.character)).size} 字、${ambiguous.length} 个位置裁定`,
    '',
    '| 字/索引 | 原始候选 | 裁定 | 当前 medians 依据 |',
    '|---|---|---|---|',
);
for (const item of ambiguous) lines.push(`| ${item.character}[${item.index}] | ${item.raw.replace('|', '\\|')} | ${item.name} | ${item.evidence}。 |`);
lines.push(
    '',
    '## 4. 无 `|` 候选与当前 medians 的显式差异',
    '',
    `以下 ${differences.length} 位均登记在脚本 \`mediansOverrides\`，不能由来源候选静默通过：`,
    '',
    '| 字/索引 | 原候选 | 最终名称 | 当前 medians 依据 |',
    '|---|---|---|---|',
);
for (const item of differences) lines.push(`| ${item.character}[${item.index}] | ${item.raw} | ${item.name} | ${item.evidence}。 |`);
const alreadyResolved = Array.from(expectedCharacters).filter(character => !expectedReadingAdditions.includes(character));
const readingCandidateTotal = Object.values(readingAdditions).reduce((total, candidates) => total + candidates.length, 0);
lines.push(
    '',
    `除上述差异与第 1 节的数字后缀归一化外，其余无 \`|\` 位置均保留来源名称。本批每字均按当前 medians 重新核对，没有机械复用前几批的部件白名单。`,
    '',
    '## 5. 读音补齐范围与候选',
    '',
    `原队列中本批 **${alreadyResolved.length} 字**已有读音（\`${alreadyResolved.join(' ')}\`），本轮不删减或改写；其余 **${Object.keys(readingAdditions).length} 字**原为 \`unresolved\`，按任务指定的 \`moe-2021\`／标准普通话、国语口径补齐。教育部官方网页逐条复核在本轮未执行（E4），所以这些值与来源声明一样保持 \`provisional\`，不得视为已完成辞书教学审核。`,
    '',
    '| 字 | 新增候选 | 字 | 新增候选 |',
    '|---|---|---|---|',
);
const additionEntries = Object.entries(readingAdditions);
for (let index = 0; index < additionEntries.length; index += 2) {
    const [leftCharacter, leftReadings] = additionEntries[index];
    const right = additionEntries[index + 1];
    lines.push(`| ${leftCharacter} | ${leftReadings.join('、')} | ${right?.[0] ?? ''} | ${right?.[1].join('、') ?? ''} |`);
}
lines.push(
    '',
    `读音目录由 844 增至 **${Object.keys(readings.entries).length}** 字，版本 \`1.7.0\`，schemaVersion 保持 1；新增 ${Object.keys(readingAdditions).length} 字共 **${readingCandidateTotal} 个候选**。新增多音字均保留并列候选，不按上下文擅选其中一个。`,
    '',
    '## 6. 哈希与发布边界',
    '',
    `manifest 从 203 增至 **${Object.keys(manifest.characters).length} 字**，保留原有数据集和 \`glyph.resourceSetSha256=${manifest.glyph.resourceSetSha256}\`。本任务没有修改 \`public/characters/\`，没有升级已有名称、读音或音频的复核状态。含歧义的 ${new Set(ambiguous.map(item => item.character)).size} 字以及第 4 节 ${differences.length} 处显式差异应是后续独立 Reviewer 的重点复核对象。`,
    '',
);
const reviewPath = path.join(root, '../docs/reviews/20261201-trad-batch6-source-check.md');
fs.writeFileSync(reviewPath, lines.join('\n'));
console.log(`已写入来源核验文档：${ambiguous.length} 处歧义，${differences.length} 处显式差异，${numeric.length} 处数字后缀归一化，共 ${strokeTotal} 笔。`);
