#!/usr/bin/env node
// T-0019：最后 24 个笔数不一致／空候选字的可重放来源快照、medians 核对与覆盖层生成。
// 原字典序列不能逐位复用；names 均由 Owner 按当前完整 medians 与部件结构逐笔裁定。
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
const dataset = 'tw-moe-medians-derived';
const reviewId = 'T-0019-tw-moe-medians-derived-review';
const expectedCharacters = '為過務權萬觀臺華歷護蘇蘭驚藥歡獲養藝塊夢舊葉諾莊';
const expectedGlyphCounts = [12, 12, 11, 22, 13, 25, 14, 11, 16, 21, 20, 21, 23, 19, 22, 17, 15, 19, 13, 14, 18, 13, 16, 11];
const expectedSourceCounts = [9, 11, 10, 21, 12, 24, 0, 10, 0, 20, 19, 20, 22, 18, 21, 16, 14, 18, 12, 13, 17, 12, 15, 10];
const simplified = new Map(Array.from('為為 過过 務务 權权 萬万 觀观 臺台 華华 歷历 護护 蘇苏 蘭兰 驚惊 藥药 歡欢 獲获 養养 藝艺 塊块 夢梦 舊旧 葉叶 諾诺 莊庄'.split(' '), pair => Array.from(pair)));

// 固定 cnchar-trad@3.2.6 原始候选；空字符串表示来源没有候选。
const rawSnapshots = `為:点,撇,横折,横折,横折钩,点2,点,点,点
過:竖,横折,横折,竖,横折钩,竖,横折,横,点,横折折撇,捺
務:横撇|横钩,点,横撇|横钩,竖钩,撇,撇,横撇|横钩,捺,横折钩,撇
權:横,竖,撇,点,横,竖,竖,竖,横折,横,竖,横折,横,撇,竖,点,横,横,横,竖,横
萬:横,竖,竖,竖,横折,横,横,竖,横折钩,竖,提,点
觀:横,竖,竖,竖,横折,横,竖,横折,横,撇,竖,点,横,横,横,竖,横,竖,横折,横,横,横,撇,竖弯钩
臺:
華:横,竖,竖,横,横,竖,竖,横,横,竖
歷:
護:点,横,横,横,竖,横折,横,横,竖,竖,撇,竖,点,横,横,横,竖,横,横撇|横钩,捺
蘇:横,竖,竖,撇,横撇|横钩,竖,横折,横,竖,横,点2,点,点,点,撇,横,竖,撇,捺
蘭:横,竖,竖,横折,横,横,竖,竖,横折钩,横,横,横,竖,横折,点,撇,横,竖,撇,点
驚:横,竖,竖,撇,横折钩,竖,横折,横,撇,横,撇,捺,横,竖,横,横,竖,横折钩,点2,点,点,点
藥:横,竖,竖,撇,竖,横折,横,横,撇折,撇折,点,撇折,撇折,点,横,竖,撇,捺
歡:横,竖,竖,竖,横折,横,竖,横折,横,撇,竖,点,横,横,横,竖,横,撇,横撇|横钩,撇,捺
獲:撇,弯钩,撇,横,竖,竖,撇,竖,点,横,横,横,竖,横,横撇|横钩,捺
養:点,撇,横,横,横,撇,捺,点,横折,横,横,竖提,撇,点
藝:横,竖,竖,横,竖,横,撇,点,横,竖,提,撇,横斜钩,点,横,横,撇折,点
塊:横,竖,提,撇,竖,横折,横,横,撇,竖弯钩,撇折,点
夢:横,竖,竖,竖,横折,竖,竖,横,点2,横撇|横钩,撇,横撇|横钩,点
舊:横,竖,竖,撇,竖,点,横,横,横,竖,横,撇,竖,横,横折,横,横
葉:横,竖,竖,横,竖,竖,横,竖弯,横,竖,撇,捺
諾:点,横,横,横,竖,横折,横,横,竖,竖,横,撇,竖,横折,横
莊:横,竖,竖,竖弯,竖,横,撇,横,竖,横`;

const decisions = [
    { character: '為', names: '撇,点,点,撇,撇,横折钩,横折钩,横折钩,点,点,点,点', components: '上部五笔 0–4；三组横折钩 5–7；四点 8–11', difference: '12/9：当前字形上部及三组折钩独立成笔，9 位候选整体不可逐位映射，不采用补空或尾部补笔。' },
    { character: '過', names: '竖,横折,竖,横,竖,横折钩,竖,横折,横,点,横折折撇,捺', components: '咼形上部 0–8；辶 9–11', difference: '12/11：当前咼形内部按实际框、竖、横拆为九笔；raw[2]/raw[3] 与轨迹不符，辶须从索引 9 起对齐。' },
    { character: '務', names: '横撇,点,横钩,竖钩,撇,撇,横,撇,捺,横折钩,撇', components: '矛 0–4；攵 5–8；力 9–10', difference: '11/10：攵在当前字形明确拆为撇、横、撇、捺四笔，不能复用原候选中合并的横撇位。' },
    { character: '權', names: '横,竖,撇,点,竖,横,竖,横,竖,横折,横,竖,横折,横,撇,竖,点,横,横,横,竖,横', components: '木 0–3；艹 4–7；两个口 8–13；隹 14–21', difference: '22/21：艹采用竖、横、竖、横四笔，较 raw 三笔艹多一笔，后续两个口与隹顺延一位。' },
    { character: '萬', names: '竖,横,竖,横,竖,横折,横,横,竖,横折钩,竖,提,点', components: '艹 0–3；日形 4–7；下部 8–12', difference: '13/12：四笔艹是当前多出的位置；其余日形外框、内横及下部按同索引轨迹重新排列。' },
    { character: '觀', names: '竖,横,竖,横,竖,横折,横,竖,横折,横,撇,竖,点,横,横,横,竖,横,竖,横折,横,横,横,撇,竖弯钩', components: '艹 0–3；两个口 4–9；隹 10–17；見 18–24', difference: '25/24：四笔艹使后续两个口、隹、見各顺延一位；見末两笔由实际左下撇和竖弯钩确定。' },
    { character: '臺', names: '横,竖,横,竖,横折,横,点,横钩,横,撇折,点,横,竖,横', components: '士 0–2；口 3–5；冖 6–7；至 8–13', difference: '14/0：cnchar-trad 无可用候选，按士、口、冖、至的当前 14 条 medians 全部派生。' },
    { character: '華', names: '竖,横,竖,横,横,横,竖,竖,横,横,竖', components: '艹 0–3；下部横竖结构 4–10', difference: '11/10：四笔艹多一位；索引 7 虽轻微左斜但为下行竖笔，索引 10 为贯穿上下的长竖。' },
    { character: '歷', names: '横,撇,撇,横,竖,撇,点,撇,横,竖,撇,捺,竖,横,竖,横', components: '厂 0–1；左禾 2–6；右禾 7–11；止 12–15', difference: '16/0：cnchar-trad 无可用候选，按厂、两个禾和止的当前 16 条 medians 全部派生。' },
    { character: '護', names: '点,横,横,横,竖,横折,横,竖,横,竖,横,撇,竖,点,横,横,横,竖,横,横撇,捺', components: '言 0–6；艹 7–10；隹 11–18；又 19–20', difference: '21/20：四笔艹多一位；言保持原位，隹及又依次后移，末位横撇、捺按长撇和右下捺轨迹择定。' },
    { character: '蘇', names: '竖,横,竖,横,撇,横撇,竖,横折,横,竖,横,点,点,点,点,撇,横,竖,撇,捺', components: '艹 0–3；魚 4–14；禾 15–19', difference: '20/19：四笔艹多一位；魚与禾整体顺延，raw 中的横撇歧义及点2只在来源快照保留。' },
    { character: '蘭', names: '竖,横,竖,横,竖,横折,横,横,竖,横折钩,横,横,横,竖,横折,点,撇,横,竖,撇,点', components: '艹 0–3；門 4–11；柬 12–20', difference: '21/20：四笔艹多一位；門按既有左竖、横折口径，柬 15/16 为点、撇而非口部两横。' },
    { character: '驚', names: '竖,横,竖,横,撇,横折钩,竖,横折,横,撇,横,撇,捺,横,竖,横,横,竖,横折钩,点,点,点,点', components: '艹 0–3；苟余部 4–8；攵 9–12；馬 13–22', difference: '23/22：四笔艹多一位；敬上部、攵和馬逐笔后移，馬末四点不与前方折钩混位。' },
    { character: '藥', names: '竖,横,竖,横,撇,竖,横折,横,横,撇折,撇折,点,撇折,撇折,点,横,竖,撇,捺', components: '艹 0–3；白 4–8；两个幺形 9–14；木 15–18', difference: '19/18：四笔艹多一位；白、两个幺形和木按实际轨迹后移，两个幺各保留撇折、撇折、点。' },
    { character: '歡', names: '竖,横,竖,横,竖,横折,横,竖,横折,横,撇,竖,点,横,横,横,竖,横,撇,横撇,撇,捺', components: '艹 0–3；两个口 4–9；隹 10–17；欠 18–21', difference: '22/21：四笔艹多一位；欠为撇、横撇、撇、捺，不能沿用 raw 末尾错位候选。' },
    { character: '獲', names: '撇,弯钩,撇,竖,横,竖,横,撇,竖,点,横,横,横,竖,横,横撇,捺', components: '犭 0–2；艹 3–6；隹 7–14；又 15–16', difference: '17/16：四笔艹多一位；犭保持原位，隹及又后移，末两笔为横撇、捺。' },
    { character: '養', names: '点,撇,横,横,竖,横,撇,捺,点,横折,横,横,竖提,撇,点', components: '羊形及撇捺 0–7；食字下部 8–14', difference: '15/14：当前上部为三横夹一竖再加撇捺；raw 将索引 4 记为横且缺少实际竖笔，下部须整体后移。' },
    { character: '藝', names: '竖,横,竖,横,横,竖,横,撇,点,横,竖,提,撇,横斜钩,点,横,横,撇折,点', components: '艹 0–3；埶余部 4–14；云 15–18', difference: '19/18：四笔艹多一位；埶余部保留横斜钩及其点，云末为横、横、撇折、点。' },
    { character: '塊', names: '横,竖,提,撇,竖,横折,横,竖,横,撇,竖弯钩,撇折,点', components: '土 0–2；鬼 3–12', difference: '13/12：鬼内日形当前拆出独立竖笔（索引 7），再写横、撇、竖弯钩、撇折、点，较 raw 多一笔。' },
    { character: '夢', names: '竖,横,竖,横,竖,横折,竖,竖,横,点,横钩,撇,横撇,点', components: '艹 0–3；罒 4–8；冖 9–10；夕 11–13', difference: '14/13：四笔艹多一位；罒内部两竖及底横、冖和夕依轨迹重排，横钩不是长横撇。' },
    { character: '舊', names: '竖,横,竖,横,撇,竖,点,横,横,横,竖,横,撇,竖,横,横折,横,横', components: '艹 0–3；隹 4–11；臼 12–17', difference: '18/17：四笔艹多一位；隹与臼顺延，臼末两横分别对应索引 16、17。' },
    { character: '葉', names: '竖,横,竖,横,横,竖,竖,横,竖折,横,竖,撇,捺', components: '艹 0–3；世形 4–8；木 9–12', difference: '13/12：四笔艹多一位；索引 8 先下后右，有明确折角，按竖折而非 raw 错位来的竖弯。' },
    { character: '諾', names: '点,横,横,横,竖,横折,横,竖,横,竖,横,横,撇,竖,横折,横', components: '言 0–6；艹 7–10；右 11–15', difference: '16/15：四笔艹多一位；右的首笔横在索引 11，长撇在 12，口为 13–15。' },
    { character: '莊', names: '竖,横,竖,横,竖弯,竖,横,撇,横,竖,横', components: '艹 0–3；爿 4–7；土 8–10', difference: '11/10：四笔艹多一位；爿首笔沿用竖弯口径，土末横为索引 10。' },
];

const rawByCharacter = new Map(rawSnapshots.split('\n').map(line => {
    const separator = line.indexOf(':');
    return [line.slice(0, separator), line.slice(separator + 1)];
}));
const records = decisions.map(record => ({ ...record, raw: rawByCharacter.get(record.character) }));
const readingAdditions = {
    為: ['wéi', 'wèi'],
    過: ['guò', 'guō', 'guo'],
    務: ['wù'],
    權: ['quán'],
    觀: ['guān', 'guàn'],
    臺: ['tái'],
    歷: ['lì'],
    護: ['hù'],
    蘇: ['sū'],
    蘭: ['lán'],
    驚: ['jīng'],
    藥: ['yào'],
    獲: ['huò'],
    養: ['yǎng'],
    藝: ['yì'],
    舊: ['jiù'],
    葉: ['yè', 'xié', 'shè'],
    諾: ['nuò'],
    莊: ['zhuāng'],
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

function sourceStrokeNames(character) {
    const sourceResult = cnchar.stroke(character, 'order', 'name');
    const names = Array.isArray(sourceResult[0]) ? sourceResult[0] : sourceResult;
    return names.length === 1 && (names[0] === '' || names[0] == null) ? [] : names;
}

const queue = JSON.parse(fs.readFileSync(path.join(root, '../docs/验收记录/trad-stroke-review-queue.json'), 'utf8'));
if (process.argv.includes('--review-medians')) {
    const requested = process.argv.slice(2).filter(argument => !argument.startsWith('--')).join('');
    const inspection = [];
    for (const record of records) {
        const { character, raw } = record;
        if (requested && !requested.includes(character)) continue;
        const glyph = JSON.parse(fs.readFileSync(path.join(glyphDirectory, `${character}.json`), 'utf8'));
        const sourceNames = sourceStrokeNames(character);
        const queued = queue.queue.find(item => item.character === character);
        inspection.push(`\n${character}: glyph=${glyph.strokes.length}, cnchar=${sourceNames.length}, reading=${queued?.readingAvailability ?? 'not-queued'}`);
        inspection.push(`raw: ${raw}`);
        inspection.push(`spell: traditional=${JSON.stringify(cnchar.spell(character, 'array', 'tone', 'poly'))}; simplified=${JSON.stringify(cnchar.spell(simplified.get(character), 'array', 'tone', 'poly'))}`);
        glyph.medians.forEach((median, index) => {
            inspection.push(`${index}\t${sourceNames[index] ?? 'NO SOURCE'}\t${medianEvidence(median)}\t${JSON.stringify(median)}`);
        });
    }
    const evidencePath = path.join(root, '../docs/reviews/20261201-trad-batch7-source-check.md');
    fs.writeFileSync(evidencePath, `${inspection.join('\n')}\n`);
    console.log(`已写入 medians 核对材料：${evidencePath}`);
    process.exit(0);
}

if (records.map(record => record.character).join('') !== expectedCharacters) throw new Error('第七批顺序或字符集漂移');
if (records.some(record => record.raw == null)) throw new Error('缺少来源快照');
const expectedReadingAdditions = '為過務權觀臺歷護蘇蘭驚藥獲養藝舊葉諾莊';
if (Object.keys(readingAdditions).join('') !== expectedReadingAdditions) throw new Error('读音补齐范围漂移');
const unresolved = queue.queue.filter(item => expectedCharacters.includes(item.character) && item.readingAvailability === 'unresolved').map(item => item.character).join('');
const isOriginalQueue = queue.summary.queued === 24 && queue.summary.missingStrokeSlots === 398;
const isCompletedQueue = queue.summary.queued === 0 && queue.summary.missingStrokeSlots === 0 && queue.summary.unresolved === 0 && queue.summary.partial === 0;
if (!isOriginalQueue && !isCompletedQueue) throw new Error('只能从 24 字、398 笔的既有队列或已清零队列重放');
if (isOriginalQueue && unresolved !== expectedReadingAdditions) throw new Error(`读音补齐必须恰好覆盖原 unresolved：${unresolved}`);

const checksums = JSON.parse(fs.readFileSync(path.join(glyphDirectory, 'checksums.json'), 'utf8'));
const audioV1 = JSON.parse(fs.readFileSync(path.join(root, '../data/resources/stroke-audio-catalog.json'), 'utf8'));
const audioV2 = JSON.parse(fs.readFileSync(path.join(root, '../data/resources/stroke-audio-v2-catalog.json'), 'utf8'));
const audioV1Names = new Set(audioV1.items.map(item => item.text));
const audioV2Items = new Map(audioV2.items.map(item => [item.text, item]));
const manifestPath = path.join(overlayDirectory, 'manifest.json');
const manifest = JSON.parse(fs.readFileSync(manifestPath, 'utf8'));
const resourceSetSha256 = manifest.glyph.resourceSetSha256;
const glyphs = new Map();

for (const [ordinal, record] of records.entries()) {
    const { character, raw, names: namesText } = record;
    const names = namesText.split(',');
    const rawNames = raw ? raw.split(',') : [];
    const glyphBytes = fs.readFileSync(path.join(glyphDirectory, `${character}.json`));
    const glyph = JSON.parse(glyphBytes.toString('utf8'));
    glyphs.set(character, glyph);
    const glyphSha256 = createHash('sha256').update(glyphBytes).digest('hex');
    const strokeCount = glyph.strokes.length;
    if (glyphSha256 !== checksums[`${character}.json`]) throw new Error(`${character}: 字形实际哈希与 checksums 不一致`);
    if (glyph.medians.length !== strokeCount) throw new Error(`${character}: strokes 与 medians 数量不一致`);
    if (strokeCount !== expectedGlyphCounts[ordinal]) throw new Error(`${character}: 字形笔数漂移`);
    const sourceNames = sourceStrokeNames(character);
    if (sourceNames.join(',') !== raw) throw new Error(`${character}: cnchar 3.2.6 原始候选漂移`);
    if (sourceNames.length !== expectedSourceCounts[ordinal]) throw new Error(`${character}: 来源笔数漂移，实际 ${sourceNames.length}，预期 ${expectedSourceCounts[ordinal]}，值 ${JSON.stringify(sourceNames)}`);
    if (sourceNames.length === strokeCount) throw new Error(`${character}: 本任务只接受笔数不一致或空候选`);
    if (names.length !== strokeCount || names.some(name => !name || name.includes('|'))) throw new Error(`${character}: 派生名称不完整`);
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
            raw: name,
            normalized: name,
            decision: 'provisional',
            source: dataset,
            review: reviewId,
        })),
    };
    const file = `characters/${character.codePointAt(0).toString(16)}.json`;
    fs.writeFileSync(path.join(overlayDirectory, file), `${JSON.stringify(overlay, null, 2)}\n`);
    manifest.characters[character] = { file, strokeCount, glyphSha256, dataset };
    console.log(`${character}: glyph=${strokeCount}, cnchar=${rawNames.length}, sha256=${glyphSha256}`);
}
if (Object.keys(manifest.characters).length !== 303) throw new Error('manifest 必须保留 279 字并新增 24 字，共 303 字');
if (manifest.glyph.resourceSetSha256 !== resourceSetSha256) throw new Error('glyph.resourceSetSha256 不得改变');
manifest.version = '1.8.0';
if (!manifest.datasets.some(item => item.id === dataset)) {
    manifest.datasets.push({
        id: dataset,
        version: 'T-0019-tw-moe-2021-medians',
        status: 'provisional',
        license: 'project-internal',
        source: '台湾／传统字形标准笔顺口径；以 public/characters/2.0.1 当前 medians 逐笔派生，cnchar-trad@3.2.6 仅作差异对照，未逐位复用不同笔数候选',
    });
}
fs.writeFileSync(manifestPath, `${JSON.stringify(manifest, null, 2)}\n`);
console.log(`已生成第七批 24 字覆盖层；manifest v${manifest.version}，共 ${Object.keys(manifest.characters).length} 字。`);

const readingsPath = path.join(root, 'src/web/character-readings-fallback.json');
const readings = JSON.parse(fs.readFileSync(readingsPath, 'utf8'));
for (const [character, candidates] of Object.entries(readingAdditions)) {
    readings.entries[character] = candidates.length === 1 ? candidates[0] : candidates;
    readings.entrySources[character] = 'moe-2021';
}
readings.version = '1.8.0';
if (Object.keys(readings.entries).length !== 919) throw new Error('读音目录必须保留 900 字并新增 19 字，共 919 字');
fs.writeFileSync(readingsPath, `${JSON.stringify(readings, null, 2)}\n`);
console.log(`已补齐 19 字原 unresolved 读音；catalog v${readings.version}，共 ${Object.keys(readings.entries).length} 字。`);

const strokeTotal = records.reduce((total, record) => total + record.names.split(',').length, 0);
const lines = [
    '# T-0019 繁体第七批 24 字笔数差异、部件与 medians 核验（2026-12-01）',
    '',
    `Owner：Claude Code。范围：\`${Array.from(expectedCharacters).join(' ')}\`。`,
    '',
    '## 1. 数据源、版本与方法',
    '',
    '- 差异对照：`cnchar-trad@3.2.6`、`cnchar@3.2.6`、`cnchar-order@3.2.6` 原始候选固定在上表脚本 `rawSnapshots`；空候选明确记为 0，不把运行时返回的空字符串当作一笔（E1）。',
    `- 对齐依据：\`public/characters/2.0.1/<char>.json\` 当前原始字节 SHA-256、\`strokes.length\` 和全部 \`medians\`。24 字共 **${strokeTotal} 笔**，每笔均核对起点、相邻折点方向和终点；坐标 x 增为右，y 增为上（E1）。`,
    '- 可重放脚本：`tools/character-capabilities/generate-trad-batch7-overlays.mjs`。原始序列与当前笔数不同，不能像前六批一样同索引择名；本批按部件和轨迹派生，meta.raw 依 `龜` 的既有做法记录派生名称，完整原字典序列保留在脚本及本文件差异表中。',
    '- 几何交叉核对：既有覆盖层中相同部件的归一化轨迹仅用于辅助比对，不自动生成最终名称；最终数组由 Owner 按每个 medians 逐位固定。',
    '- 所有名称同时存在于 v1/v2 笔画音频目录，且 v2 文件存在（E1）；音频仍为 `pending-listening`，本任务未做听审。',
    `- 逐字文件与 manifest 均绑定当前 glyphSha256、strokeCount 和 \`${dataset}\`，全部 \`decision=provisional\`。complete 只表示每笔有名称，不表示教学审核通过。`,
    '',
    '## 2. 每字笔数差异、部件拆解与最终名称',
    '',
    '| 字 | 字形/字典笔数 | 部件拆解（零基索引） | 差异原因与处理 | 最终名称（零基顺序） |',
    '|---|---:|---|---|---|',
];
for (const record of records) {
    const glyphCount = glyphs.get(record.character).strokes.length;
    const sourceCount = sourceStrokeNames(record.character).length;
    lines.push(`| ${record.character} | ${glyphCount}/${sourceCount} | ${record.components} | ${record.difference} | ${record.names.split(',').join('、')} |`);
}
lines.push(
    '',
    '## 3. 398 笔逐位 medians 对齐记录',
    '',
    '索引均从 0 开始。方向列压缩连续同向段，完整原始坐标仍可由生成脚本的 `--review-medians` 模式重放；下表起终点与方向足以区分本批的横/竖/撇/捺、折钩及错位位置。',
    '',
    '| 字/索引 | 最终名称 | medians 起点→终点与折点方向 |',
    '|---:|---|---|',
);
for (const record of records) {
    const glyph = glyphs.get(record.character);
    record.names.split(',').forEach((name, index) => {
        lines.push(`| ${record.character}[${index}] | ${name} | ${medianEvidence(glyph.medians[index])}。 |`);
    });
}
const alreadyResolved = Array.from(expectedCharacters).filter(character => !Object.hasOwn(readingAdditions, character));
const readingCandidateTotal = Object.values(readingAdditions).reduce((total, candidates) => total + candidates.length, 0);
lines.push(
    '',
    '## 4. 读音补齐范围与候选',
    '',
    `本批已有读音的 **${alreadyResolved.length} 字**为 \`${alreadyResolved.join(' ')}\`，本轮不改写。其余 **19 字**原为 unresolved，新增如下候选，全部保持 provisional：`,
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
    `读音目录由 900 增至 **${Object.keys(readings.entries).length} 字**，版本 \`1.8.0\`、schemaVersion 1；新增 19 字共 **${readingCandidateTotal} 个候选**。為、過、觀、葉保留多音并列，不按上下文擅选。過另保留轻声 guo；葉保留 yè、xié、shè。`,
    '',
    '候选以任务允许的 moe-2021／标准普通话、国语口径登记，并用本机 cnchar 多音结果交叉核对；教育部官方网页逐条复核未执行（E4），不得把来源字段理解为已经完成官方辞书教学审核。',
    '',
    '## 5. 哈希与发布边界',
    '',
    `manifest 从 279 增至 **${Object.keys(manifest.characters).length} 字**，新增数据集 \`${dataset}\`，保留 \`glyph.resourceSetSha256=${manifest.glyph.resourceSetSha256}\`。本任务没有修改 \`public/characters/\`，没有升级已有名称、读音或音频的复核状态。24 字全部属于笔数不一致或空候选派生，均应作为后续独立 Reviewer 的重点复核对象。`,
    '',
);
const reviewPath = path.join(root, '../docs/reviews/20261201-trad-batch7-source-check.md');
fs.writeFileSync(reviewPath, lines.join('\n'));
console.log(`已写入来源核验文档：24 字、${strokeTotal} 笔逐位记录；19 字、${readingCandidateTotal} 个新增读音候选。`);
