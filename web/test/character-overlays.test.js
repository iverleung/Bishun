import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { CharacterStore } from '../src/data/character-store.js';
import { CapabilityOverlays } from '../src/data/capability-overlays.js';
import { PlaybackController } from '../src/playback/controller.js';
import { buildCharacterCapability } from '../src/data/character-capability.js';
import { v3 } from '../src/engine/recognition/v3.js';
import { characterReadingCandidates } from '../src/web/character-info.js';
import { loadOverlay, validateOverlayPackage } from '../tools/character-capabilities/check-overlays.mjs';

const root = new URL('../', import.meta.url);
const json = value => new Response(JSON.stringify(value), { headers: { 'content-type': 'application/json' } });
const readJson = relative => JSON.parse(fs.readFileSync(new URL(relative, root), 'utf8'));
const flush = () => new Promise(resolve => setImmediate(resolve));
const deferred = () => { let resolve; const promise = new Promise(done => { resolve = done; }); return { promise, resolve }; };

/** 直接读仓库内真实资源，端到端覆盖“运行时按 resourceUrl 请求”的路径。 */
async function diskFetch(url) {
    const path = `public${decodeURIComponent(new URL(url, 'http://bishun.test').pathname)}`;
    const body = fs.readFileSync(new URL(path, root), 'utf8');
    return json(JSON.parse(body));
}

function playbackHarness({ fetchImpl = diskFetch, overlays } = {}) {
    const source = overlays ?? new CapabilityOverlays({ fetchImpl });
    const store = new CharacterStore({ fetchImpl, overlays: source });
    const prepared = [];
    const audio = { cancel() {}, async prepare(name) { prepared.push(name); return {}; }, async start() {} };
    const animation = { cancel() {}, async animate() {} };
    const player = new PlaybackController({ store, audio, animation, onChange() {}, wait: async () => {} });
    return { player, prepared, store, overlays: source };
}

test('target overlays bind the current glyph hash and stay provisional', () => {
    const { manifest, characters } = validateOverlayPackage();
    assert.equal(manifest.version, '1.8.0');
    assert.equal(characters.length, 303);

    const xue = loadOverlay('學');
    assert.equal(xue.strokeCount, 16);
    assert.equal(xue.strokeNameStatus, 'complete');
    assert.deepEqual(xue.strokeNames, [
        '撇', '竖', '横', '横', '撇', '点', '撇', '点',
        '横折', '横', '横', '点', '横钩', '横钩', '竖钩', '横',
    ]);
    assert.ok(xue.strokeNameMeta.every(meta => meta.decision === 'provisional' && meta.source === 'cnchar-trad-order'));

    const ti = loadOverlay('體');
    assert.equal(ti.strokeCount, 23);
    assert.equal(ti.strokeNameStatus, 'complete');
    assert.deepEqual(ti.strokeNames, [
        '竖', '横折', '竖', '横', '点', '横折', '竖', '横折钩', '横', '横',
        '竖', '横折', '横', '竖', '竖', '横', '横', '竖', '横折', '横', '点', '撇', '横',
    ]);
    assert.ok(ti.strokeNameMeta.every(meta => meta.decision === 'provisional' && meta.source === 'tw-moe-23stroke-derived'));

    for (const [character, strokeCount] of [['學', 16], ['體', 23]]) {
        const overlay = loadOverlay(character);
        const capability = buildCharacterCapability({
            character,
            strokeCount,
            dictionaryNames: v3.getStrokeNames(character),
            readings: characterReadingCandidates(character),
            overlay,
            glyphSha256: overlay.glyphSha256,
        });
        assert.equal(capability.strokeAvailability, 'complete');
        assert.deepEqual(capability.strokeNames, overlay.strokeNames);
        assert.equal(capability.strokeDetails.length, strokeCount);
        assert.ok(capability.strokeDetails.every(detail => detail.review === 'provisional'));
        assert.equal(capability.readingState, 'resolved');
        assert.equal(capability.ambiguity, 'single');
        assert.equal(capability.readingDetails.length, 1);
    }
});

test('膽 overlay binds the current glyph hash and stays provisional', () => {
    const { manifest, characters } = validateOverlayPackage();
    assert.equal(manifest.version, '1.8.0');
    assert.equal(characters.length, 303);
    const overlay = loadOverlay('膽');
    assert.equal(overlay.strokeCount, 17);
    assert.equal(overlay.strokeNameStatus, 'complete');
    assert.equal(overlay.strokeNames[5], '横撇');
    assert.ok(overlay.strokeNameMeta.every(meta => meta.decision === 'provisional' && meta.source === 'legacy-correction'));

    const capability = buildCharacterCapability({
        character: '膽',
        strokeCount: 17,
        dictionaryNames: v3.getStrokeNames('膽'),
        readings: characterReadingCandidates('膽'),
        overlay,
        glyphSha256: overlay.glyphSha256,
    });
    assert.equal(capability.strokeAvailability, 'complete');
    assert.equal(capability.strokeDetails.length, 17);
    assert.ok(capability.strokeDetails.every(detail => detail.review === 'provisional'));
    assert.equal(capability.strokeDetails[5].name, '横撇');
    assert.equal(capability.strokeDetails[5].reviewId, 'T-0007-baseline');
});

const tradTop20 = Array.from('愛語書門馬魚車東飛雲電龍龜鬱簡筆鳥長風國');
const tradBatch2 = Array.from('說時來會對這們發後裡麼沒動開現當進點業將間問從實軍無與機應戰');
const tradBatch3 = Array.from('頭見給兒聲員論義幾認變總結場計資區隊聽達強難設記類據邊規覺術領傳師讓識導爭運聯濟');
const tradBatch4 = Array.from('親議證轉準遠單羅擊連調團價黨級離請際復線滿視須寫稱醫專費盡較僅選紅響雖參眾構節維劃敵陳態興驗責營夠續');
const tradBatch5 = Array.from('講緊黃絕項紀舉殺訴細願錢網熱屬職樂剛獨彈錯試腦預陽繼傷險陸習勞環負樹層漢靜靈協勝階審堅媽劉讀壓銀買懷執亂幫歲優鐵稅陣腳頓');
const tradBatch6 = Array.from('島戶評寶釋顧貨歐聞壞討麗監臨艦雜灣減測敗劍漸貴槍樓縣畫遺謝魯慮銷鐘詩趕劇損錄鄉歸飯額順輸搖脫補謂療澤滅鮮詞聖擇尋廠奧載宮陰園謀孫頂鎮練爺館礎寧紙諸訓絲戲');
const tradBatch7 = Array.from('為過務權萬觀臺華歷護蘇蘭驚藥歡獲養藝塊夢舊葉諾莊');

test('T-0012 Top 20 overlays are complete, provisional, glyph-bound and audio-resolvable', () => {
    const { manifest, characters } = validateOverlayPackage();
    assert.equal(manifest.version, '1.8.0');
    assert.equal(characters.length, 303);
    assert.ok(manifest.datasets.some(dataset => dataset.id === 'tw-moe-18stroke-derived' && dataset.status === 'provisional'));
    const checksums = readJson('public/characters/2.0.1/checksums.json');
    const audioV1 = new Set(readJson('../data/resources/stroke-audio-catalog.json').items.map(item => item.text));
    const audioV2 = new Set(readJson('../data/resources/stroke-audio-v2-catalog.json').items.map(item => item.text));
    let strokeSlots = 0;

    for (const character of tradTop20) {
        const glyph = readJson(`public/characters/2.0.1/${character}.json`);
        const entry = manifest.characters[character];
        const overlay = loadOverlay(character);
        assert.ok(entry, `${character} 必须登记到 manifest`);
        assert.equal(entry.glyphSha256, checksums[`${character}.json`], character);
        assert.equal(entry.strokeCount, glyph.strokes.length, character);
        assert.equal(entry.strokeCount, glyph.medians.length, character);
        assert.equal(overlay.glyphSha256, entry.glyphSha256, character);
        assert.equal(overlay.strokeCount, entry.strokeCount, character);
        assert.equal(overlay.strokeNameStatus, 'complete', character);
        assert.equal(overlay.strokeNames.length, overlay.strokeCount, character);
        assert.equal(overlay.strokeNameMeta.length, overlay.strokeCount, character);
        assert.ok(overlay.strokeNames.every(name => typeof name === 'string' && name.length > 0 && !name.includes('|')), character);
        assert.ok(overlay.strokeNameMeta.every((meta, index) => meta.index === index
            && meta.normalized === overlay.strokeNames[index]
            && meta.decision === 'provisional'
            && meta.source === entry.dataset
            && meta.review.startsWith('T-0012-')), character);
        for (const name of overlay.strokeNames) {
            assert.ok(audioV1.has(name), `${character}: v1 缺少 ${name}`);
            assert.ok(audioV2.has(name), `${character}: v2 缺少 ${name}`);
        }
        strokeSlots += overlay.strokeCount;
    }
    assert.equal(strokeSlots, 247);

    assert.deepEqual(loadOverlay('門').strokeNames.slice(0, 4), ['竖', '横折', '横', '横']);
    assert.deepEqual(loadOverlay('簡').strokeNames.slice(6, 10), ['竖', '横折', '横', '横']);
    assert.deepEqual(loadOverlay('飛').strokeNames, ['横斜钩', '撇', '点', '撇', '撇', '横斜钩', '撇', '点', '竖']);
    assert.equal(loadOverlay('愛').strokeNames[5], '横钩');
    assert.equal(loadOverlay('愛').strokeNames[7], '卧钩');
    assert.equal(loadOverlay('愛').strokeNames[11], '横撇');
    assert.equal(loadOverlay('魚').strokeNames[1], '横撇');
    assert.equal(loadOverlay('雲').strokeNames[2], '横钩');
    assert.equal(loadOverlay('電').strokeNames[2], '横钩');
    assert.equal(loadOverlay('龍').strokeNames[10], '竖折撇');
    assert.equal(loadOverlay('鬱').strokeNames[15], '横钩');
    assert.equal(loadOverlay('國').strokeNames[7], '斜钩');
    assert.deepEqual(loadOverlay('龜').strokeNames, [
        '撇', '横撇', '竖', '横折', '横', '横', '竖', '竖弯钩', '横折',
        '横', '横', '横折', '横', '横', '横折', '撇', '点', '横',
    ]);
    assert.ok(loadOverlay('龜').strokeNameMeta.every(meta => meta.source === 'tw-moe-18stroke-derived'));
});

test('T-0014 batch 2 overlays are complete, provisional, glyph-bound and audio-resolvable', () => {
    const { manifest, characters } = validateOverlayPackage();
    assert.equal(manifest.version, '1.8.0');
    assert.equal(characters.length, 303);
    const checksums = readJson('public/characters/2.0.1/checksums.json');
    const audioV1 = new Set(readJson('../data/resources/stroke-audio-catalog.json').items.map(item => item.text));
    const audioV2 = new Set(readJson('../data/resources/stroke-audio-v2-catalog.json').items.map(item => item.text));
    let strokeSlots = 0;

    for (const character of tradBatch2) {
        const glyph = readJson(`public/characters/2.0.1/${character}.json`);
        const entry = manifest.characters[character];
        const overlay = loadOverlay(character);
        assert.ok(entry, `${character} 必须登记到 manifest`);
        assert.equal(entry.dataset, 'cnchar-trad-order', character);
        assert.equal(entry.glyphSha256, checksums[`${character}.json`], character);
        assert.equal(entry.strokeCount, glyph.strokes.length, character);
        assert.equal(entry.strokeCount, glyph.medians.length, character);
        assert.equal(overlay.glyphSha256, entry.glyphSha256, character);
        assert.equal(overlay.strokeCount, entry.strokeCount, character);
        assert.equal(overlay.strokeNameStatus, 'complete', character);
        assert.equal(overlay.strokeNames.length, overlay.strokeCount, character);
        assert.equal(overlay.strokeNameMeta.length, overlay.strokeCount, character);
        assert.ok(overlay.strokeNames.every(name => typeof name === 'string' && name.length > 0 && !name.includes('|')), character);
        assert.ok(overlay.strokeNameMeta.every((meta, index) => meta.index === index
            && typeof meta.raw === 'string' && meta.raw.length > 0
            && meta.normalized === overlay.strokeNames[index]
            && meta.decision === 'provisional'
            && meta.source === 'cnchar-trad-order'
            && meta.review === 'T-0014-cnchar-trad-3.2.6-medians-review'), character);
        for (const name of overlay.strokeNames) {
            assert.ok(audioV1.has(name), `${character}: v1 缺少 ${name}`);
            assert.ok(audioV2.has(name), `${character}: v2 缺少 ${name}`);
        }
        strokeSlots += overlay.strokeCount;
    }
    assert.equal(strokeSlots, 363);

    assert.deepEqual(loadOverlay('說').strokeNames.slice(7, 9), ['点', '撇']);
    assert.deepEqual(loadOverlay('們').strokeNames.slice(2, 6), ['竖', '横折', '横', '横']);
    assert.deepEqual(loadOverlay('發').strokeNames, ['横撇', '点', '撇', '撇', '捺', '横折', '横', '竖折折钩', '撇', '横折弯', '横撇', '捺']);
    assert.deepEqual(loadOverlay('動').strokeNames.slice(6, 9), ['竖', '横', '提']);
    for (const character of ['開', '間', '問']) {
        assert.deepEqual(loadOverlay(character).strokeNames.slice(0, 4), ['竖', '横折', '横', '横'], character);
    }
    assert.equal(loadOverlay('當').strokeNames[4], '横钩');
    assert.equal(loadOverlay('當').strokeNameMeta[3].raw, '点2');
    assert.equal(loadOverlay('沒').strokeNames[5], '横撇');
    assert.equal(loadOverlay('與').strokeNames[5], '竖折折');
    assert.equal(loadOverlay('機').strokeNames[13], '斜钩');
    assert.equal(loadOverlay('應').strokeNames[14], '卧钩');
    assert.equal(loadOverlay('戰').strokeNames[13], '斜钩');
});

test('T-0015 batch 3 overlays are complete, provisional, glyph-bound and audio-resolvable', () => {
    const { manifest, characters } = validateOverlayPackage();
    assert.equal(manifest.version, '1.8.0');
    assert.equal(characters.length, 303);
    const checksums = readJson('public/characters/2.0.1/checksums.json');
    const audioV1 = new Set(readJson('../data/resources/stroke-audio-catalog.json').items.map(item => item.text));
    const audioV2 = new Set(readJson('../data/resources/stroke-audio-v2-catalog.json').items.map(item => item.text));
    let strokeSlots = 0;

    for (const character of tradBatch3) {
        const glyph = readJson(`public/characters/2.0.1/${character}.json`);
        const entry = manifest.characters[character];
        const overlay = loadOverlay(character);
        assert.ok(entry, `${character} 必须登记到 manifest`);
        assert.equal(entry.dataset, 'cnchar-trad-order', character);
        assert.equal(entry.glyphSha256, checksums[`${character}.json`], character);
        assert.equal(entry.strokeCount, glyph.strokes.length, character);
        assert.equal(entry.strokeCount, glyph.medians.length, character);
        assert.equal(overlay.glyphSha256, entry.glyphSha256, character);
        assert.equal(overlay.strokeCount, entry.strokeCount, character);
        assert.equal(overlay.strokeNameStatus, 'complete', character);
        assert.equal(overlay.strokeNames.length, overlay.strokeCount, character);
        assert.equal(overlay.strokeNameMeta.length, overlay.strokeCount, character);
        assert.ok(overlay.strokeNames.every(name => typeof name === 'string' && name.length > 0 && !name.includes('|')), character);
        assert.ok(overlay.strokeNameMeta.every((meta, index) => meta.index === index
            && typeof meta.raw === 'string' && meta.raw.length > 0
            && meta.normalized === overlay.strokeNames[index]
            && meta.decision === 'provisional'
            && meta.source === 'cnchar-trad-order'
            && meta.review === 'T-0015-cnchar-trad-3.2.6-medians-review'), character);
        for (const name of overlay.strokeNames) {
            assert.ok(audioV1.has(name), `${character}: v1 缺少 ${name}`);
            assert.ok(audioV2.has(name), `${character}: v2 缺少 ${name}`);
        }
        strokeSlots += overlay.strokeCount;
    }
    assert.equal(strokeSlots, 561);

    assert.deepEqual(loadOverlay('聲').strokeNames.slice(8, 10), ['横折弯', '横撇']);
    assert.equal(loadOverlay('義').strokeNames[10], '斜钩');
    assert.equal(loadOverlay('幾').strokeNames[9], '斜钩');
    assert.equal(loadOverlay('認').strokeNames[11], '卧钩');
    assert.deepEqual(loadOverlay('總').strokeNames.slice(10, 15), ['横撇', '点', '横', '点', '卧钩']);
    assert.equal(loadOverlay('資').strokeNames[3], '横撇');
    assert.equal(loadOverlay('隊').strokeNames[0], '横撇弯钩');
    assert.equal(loadOverlay('聽').strokeNames[19], '卧钩');
    assert.deepEqual(loadOverlay('設').strokeNames.slice(8, 10), ['横折弯', '横撇']);
    assert.equal(loadOverlay('據').strokeNames[5], '横撇');
    assert.equal(loadOverlay('邊').strokeNames[8], '横钩');
    assert.equal(loadOverlay('覺').strokeNames[12], '横钩');
    assert.equal(loadOverlay('領').strokeNames[3], '横撇');
    assert.equal(loadOverlay('識').strokeNames[16], '斜钩');
    assert.equal(loadOverlay('運').strokeNames[1], '横钩');
    assert.equal(loadOverlay('給').strokeNameMeta[3].raw, '点2');
    assert.deepEqual(loadOverlay('認').strokeNameMeta.slice(9, 11).map(meta => meta.raw), ['点2', '点2']);
});

test('T-0016 batch 4 overlays are complete, provisional, glyph-bound and audio-resolvable', () => {
    const { manifest, characters } = validateOverlayPackage();
    assert.equal(manifest.version, '1.8.0');
    assert.equal(characters.length, 303);
    const checksums = readJson('public/characters/2.0.1/checksums.json');
    const audioV1 = new Set(readJson('../data/resources/stroke-audio-catalog.json').items.map(item => item.text));
    const audioV2 = new Set(readJson('../data/resources/stroke-audio-v2-catalog.json').items.map(item => item.text));
    let strokeSlots = 0;

    for (const character of tradBatch4) {
        const glyph = readJson(`public/characters/2.0.1/${character}.json`);
        const entry = manifest.characters[character];
        const overlay = loadOverlay(character);
        assert.ok(entry, `${character} 必须登记到 manifest`);
        assert.equal(entry.dataset, 'cnchar-trad-order', character);
        assert.equal(entry.glyphSha256, checksums[`${character}.json`], character);
        assert.equal(entry.strokeCount, glyph.strokes.length, character);
        assert.equal(entry.strokeCount, glyph.medians.length, character);
        assert.equal(overlay.glyphSha256, entry.glyphSha256, character);
        assert.equal(overlay.strokeCount, entry.strokeCount, character);
        assert.equal(overlay.strokeNameStatus, 'complete', character);
        assert.equal(overlay.strokeNames.length, overlay.strokeCount, character);
        assert.equal(overlay.strokeNameMeta.length, overlay.strokeCount, character);
        assert.ok(overlay.strokeNames.every(name => typeof name === 'string' && name.length > 0 && !name.includes('|')), character);
        assert.ok(overlay.strokeNameMeta.every((meta, index) => meta.index === index
            && typeof meta.raw === 'string' && meta.raw.length > 0
            && meta.normalized === overlay.strokeNames[index]
            && meta.decision === 'provisional'
            && meta.source === 'cnchar-trad-order'
            && meta.review === 'T-0016-cnchar-trad-3.2.6-medians-review'), character);
        for (const name of overlay.strokeNames) {
            assert.ok(audioV1.has(name), `${character}: v1 缺少 ${name}`);
            assert.ok(audioV2.has(name), `${character}: v2 缺少 ${name}`);
        }
        strokeSlots += overlay.strokeCount;
    }
    assert.equal(strokeSlots, 725);

    assert.equal(loadOverlay('議').strokeNames[17], '斜钩');
    assert.equal(loadOverlay('證').strokeNames[7], '横撇');
    assert.equal(loadOverlay('遠').strokeNames[7], '竖提');
    assert.deepEqual(loadOverlay('擊').strokeNames.slice(10, 12), ['横折弯', '横撇']);
    assert.equal(loadOverlay('黨').strokeNames[4], '横钩');
    assert.deepEqual(loadOverlay('際').strokeNames.slice(0, 7), ['横撇弯钩', '竖', '撇', '横撇', '点', '点', '横撇']);
    assert.equal(loadOverlay('線').strokeNames[12], '横撇');
    assert.equal(loadOverlay('視').strokeNames[1], '横撇');
    assert.equal(loadOverlay('寫').strokeNames[2], '横钩');
    assert.deepEqual(loadOverlay('稱').strokeNames.slice(11, 13), ['横', '竖']);
    assert.deepEqual(loadOverlay('醫').strokeNames.slice(8, 11), ['横折弯', '横撇', '捺']);
    assert.equal(loadOverlay('響').strokeNames[9], '横撇弯钩');
    assert.deepEqual(loadOverlay('構').strokeNames.slice(11, 13), ['横', '竖']);
    assert.equal(loadOverlay('陳').strokeNames[0], '横撇弯钩');
    assert.equal(loadOverlay('態').strokeNames[11], '卧钩');
    assert.equal(loadOverlay('興').strokeNames[10], '横撇');
    assert.equal(loadOverlay('營').strokeNames[9], '横钩');
    assert.deepEqual(loadOverlay('夠').strokeNames.slice(1, 5), ['横撇', '点', '撇', '横撇']);
    assert.equal(loadOverlay('羅').strokeNameMeta[8].raw, '点2');
    assert.deepEqual(loadOverlay('營').strokeNameMeta.slice(0, 9).filter(meta => meta.raw === '点2').map(meta => meta.index), [0, 4, 8]);
});

test('T-0017 batch 5 overlays are complete, provisional, glyph-bound and audio-resolvable', () => {
    const { manifest, characters } = validateOverlayPackage();
    assert.equal(manifest.version, '1.8.0');
    assert.equal(characters.length, 303);
    const checksums = readJson('public/characters/2.0.1/checksums.json');
    const audioV1 = new Set(readJson('../data/resources/stroke-audio-catalog.json').items.map(item => item.text));
    const audioV2 = new Set(readJson('../data/resources/stroke-audio-v2-catalog.json').items.map(item => item.text));
    let strokeSlots = 0;

    for (const character of tradBatch5) {
        const glyph = readJson(`public/characters/2.0.1/${character}.json`);
        const entry = manifest.characters[character];
        const overlay = loadOverlay(character);
        assert.ok(entry, `${character} 必须登记到 manifest`);
        assert.equal(entry.dataset, 'cnchar-trad-order', character);
        assert.equal(entry.glyphSha256, checksums[`${character}.json`], character);
        assert.equal(entry.strokeCount, glyph.strokes.length, character);
        assert.equal(entry.strokeCount, glyph.medians.length, character);
        assert.equal(overlay.glyphSha256, entry.glyphSha256, character);
        assert.equal(overlay.strokeCount, entry.strokeCount, character);
        assert.equal(overlay.strokeNameStatus, 'complete', character);
        assert.equal(overlay.strokeNames.length, overlay.strokeCount, character);
        assert.equal(overlay.strokeNameMeta.length, overlay.strokeCount, character);
        assert.ok(overlay.strokeNames.every(name => typeof name === 'string' && name.length > 0 && !name.includes('|')), character);
        assert.ok(overlay.strokeNameMeta.every((meta, index) => meta.index === index
            && typeof meta.raw === 'string' && meta.raw.length > 0
            && meta.normalized === overlay.strokeNames[index]
            && meta.decision === 'provisional'
            && meta.source === 'cnchar-trad-order'
            && meta.review === 'T-0017-cnchar-trad-3.2.6-medians-review'), character);
        for (const name of overlay.strokeNames) {
            assert.ok(audioV1.has(name), `${character}: v1 缺少 ${name}`);
            assert.ok(audioV2.has(name), `${character}: v2 缺少 ${name}`);
        }
        strokeSlots += overlay.strokeCount;
    }
    assert.equal(strokeSlots, 850);

    assert.deepEqual(loadOverlay('講').strokeNames.slice(14, 16), ['横', '竖']);
    assert.equal(loadOverlay('緊').strokeNames[6], '横撇');
    assert.equal(loadOverlay('舉').strokeNames[5], '竖折撇');
    assert.deepEqual(loadOverlay('殺').strokeNames.slice(7, 9), ['横折弯', '横撇']);
    assert.deepEqual(loadOverlay('錢').strokeNames.slice(8, 14), ['横', '斜钩', '撇', '点', '横', '斜钩']);
    assert.equal(loadOverlay('屬').strokeNames[6], '点');
    assert.equal(loadOverlay('職').strokeNames[15], '斜钩');
    assert.equal(loadOverlay('試').strokeNames[11], '斜钩');
    assert.deepEqual(loadOverlay('預').strokeNames.slice(0, 3), ['横撇', '点', '横撇']);
    assert.equal(loadOverlay('陽').strokeNames[0], '横撇弯钩');
    assert.equal(loadOverlay('勞').strokeNames[9], '横钩');
    assert.equal(loadOverlay('負').strokeNames[1], '横撇');
    assert.equal(loadOverlay('靈').strokeNames[2], '横钩');
    assert.equal(loadOverlay('審').strokeNames[2], '横钩');
    assert.equal(loadOverlay('堅').strokeNames[6], '横撇');
    assert.deepEqual(loadOverlay('亂').strokeNames.slice(4, 11), ['横撇', '点', '竖', '横折钩', '撇折', '点', '横撇']);
    assert.equal(loadOverlay('歲').strokeNames[10], '斜钩');
    assert.deepEqual(loadOverlay('優').strokeNames.slice(9, 16), ['横钩', '点', '卧钩', '点', '点', '撇', '横撇']);
    assert.equal(loadOverlay('鐵').strokeNames[18], '斜钩');
    assert.deepEqual(loadOverlay('稅').strokeNames.slice(5, 7), ['点', '撇']);
    for (const character of ['陽', '險', '陸', '階', '陣']) assert.equal(loadOverlay(character).strokeNames[0], '横撇弯钩');
    assert.deepEqual(loadOverlay('勞').strokeNameMeta.filter(meta => meta.raw === '点2').map(meta => meta.index), [0, 4, 8]);
    assert.deepEqual(loadOverlay('優').strokeNameMeta.filter(meta => meta.raw === '点2').map(meta => meta.index), [8, 10]);
});

test('T-0018 batch 6 overlays are complete, provisional, glyph-bound and audio-resolvable', () => {
    const { manifest, characters } = validateOverlayPackage();
    assert.equal(manifest.version, '1.8.0');
    assert.equal(characters.length, 303);
    const checksums = readJson('public/characters/2.0.1/checksums.json');
    const audioV1 = new Set(readJson('../data/resources/stroke-audio-catalog.json').items.map(item => item.text));
    const audioV2 = new Set(readJson('../data/resources/stroke-audio-v2-catalog.json').items.map(item => item.text));
    let strokeSlots = 0;

    for (const character of tradBatch6) {
        const glyph = readJson(`public/characters/2.0.1/${character}.json`);
        const entry = manifest.characters[character];
        const overlay = loadOverlay(character);
        assert.ok(entry, `${character} 必须登记到 manifest`);
        assert.equal(entry.dataset, 'cnchar-trad-order', character);
        assert.equal(entry.glyphSha256, checksums[`${character}.json`], character);
        assert.equal(entry.strokeCount, glyph.strokes.length, character);
        assert.equal(entry.strokeCount, glyph.medians.length, character);
        assert.equal(overlay.glyphSha256, entry.glyphSha256, character);
        assert.equal(overlay.strokeCount, entry.strokeCount, character);
        assert.equal(overlay.strokeNameStatus, 'complete', character);
        assert.equal(overlay.strokeNames.length, overlay.strokeCount, character);
        assert.equal(overlay.strokeNameMeta.length, overlay.strokeCount, character);
        assert.ok(overlay.strokeNames.every(name => typeof name === 'string' && name.length > 0 && !name.includes('|')), character);
        assert.ok(overlay.strokeNameMeta.every((meta, index) => meta.index === index
            && typeof meta.raw === 'string' && meta.raw.length > 0
            && meta.normalized === overlay.strokeNames[index]
            && meta.decision === 'provisional'
            && meta.source === 'cnchar-trad-order'
            && meta.review === 'T-0018-cnchar-trad-3.2.6-medians-review'), character);
        for (const name of overlay.strokeNames) {
            assert.ok(audioV1.has(name), `${character}: v1 缺少 ${name}`);
            assert.ok(audioV2.has(name), `${character}: v2 缺少 ${name}`);
        }
        strokeSlots += overlay.strokeCount;
    }
    assert.equal(tradBatch6.length, 76);
    assert.equal(strokeSlots, 1093);

    assert.deepEqual(loadOverlay('戶').strokeNames, ['点', '横折', '横', '撇']);
    assert.deepEqual(loadOverlay('聞').strokeNames.slice(0, 4), ['竖', '横折', '横', '横']);
    assert.equal(loadOverlay('劍').strokeNames[1], '捺');
    assert.equal(loadOverlay('縣').strokeNames[5], '竖提');
    assert.deepEqual(loadOverlay('脫').strokeNames.slice(4, 6), ['点', '撇']);
    assert.deepEqual(loadOverlay('鎮').strokeNames.slice(8, 10), ['竖弯钩', '撇']);
    assert.equal(loadOverlay('鎮').strokeNames[15], '竖折');
    assert.equal(loadOverlay('寶').strokeNames[2], '横钩');
    assert.equal(loadOverlay('慮').strokeNames[12], '卧钩');
    assert.equal(loadOverlay('鄉').strokeNames[9], '横撇弯钩');
    assert.equal(loadOverlay('紙').strokeNames[9], '斜钩');
    assert.equal(loadOverlay('戲').strokeNames[14], '斜钩');
    assert.equal(loadOverlay('寧').strokeNameMeta[1].raw, '点2');
    assert.deepEqual(loadOverlay('灣').strokeNameMeta.filter(meta => meta.raw === '点2').map(meta => meta.index), [13, 19]);
});

test('T-0019 batch 7 mismatch overlays are complete, provisional, glyph-bound and audio-resolvable', () => {
    const { manifest, characters } = validateOverlayPackage();
    assert.equal(manifest.version, '1.8.0');
    assert.equal(characters.length, 303);
    assert.ok(manifest.datasets.some(dataset => dataset.id === 'tw-moe-medians-derived' && dataset.status === 'provisional'));
    const checksums = readJson('public/characters/2.0.1/checksums.json');
    const audioV1 = new Set(readJson('../data/resources/stroke-audio-catalog.json').items.map(item => item.text));
    const audioV2 = new Set(readJson('../data/resources/stroke-audio-v2-catalog.json').items.map(item => item.text));
    let strokeSlots = 0;

    for (const character of tradBatch7) {
        const glyph = readJson(`public/characters/2.0.1/${character}.json`);
        const entry = manifest.characters[character];
        const overlay = loadOverlay(character);
        assert.ok(entry, `${character} 必须登记到 manifest`);
        assert.equal(entry.dataset, 'tw-moe-medians-derived', character);
        assert.equal(entry.glyphSha256, checksums[`${character}.json`], character);
        assert.equal(entry.strokeCount, glyph.strokes.length, character);
        assert.equal(entry.strokeCount, glyph.medians.length, character);
        assert.equal(overlay.glyphSha256, entry.glyphSha256, character);
        assert.equal(overlay.strokeCount, entry.strokeCount, character);
        assert.equal(overlay.strokeNameStatus, 'complete', character);
        assert.equal(overlay.strokeNames.length, overlay.strokeCount, character);
        assert.equal(overlay.strokeNameMeta.length, overlay.strokeCount, character);
        assert.ok(overlay.strokeNames.every(name => typeof name === 'string' && name.length > 0 && !name.includes('|')), character);
        assert.ok(overlay.strokeNameMeta.every((meta, index) => meta.index === index
            && meta.raw === overlay.strokeNames[index]
            && meta.normalized === overlay.strokeNames[index]
            && meta.decision === 'provisional'
            && meta.source === 'tw-moe-medians-derived'
            && meta.review === 'T-0019-tw-moe-medians-derived-review'), character);
        for (const name of overlay.strokeNames) {
            assert.ok(audioV1.has(name), `${character}: v1 缺少 ${name}`);
            assert.ok(audioV2.has(name), `${character}: v2 缺少 ${name}`);
        }
        strokeSlots += overlay.strokeCount;
    }
    assert.equal(tradBatch7.length, 24);
    assert.equal(strokeSlots, 398);

    assert.deepEqual(loadOverlay('為').strokeNames, ['撇', '点', '点', '撇', '撇', '横折钩', '横折钩', '横折钩', '点', '点', '点', '点']);
    assert.deepEqual(loadOverlay('過').strokeNames, ['竖', '横折', '竖', '横', '竖', '横折钩', '竖', '横折', '横', '点', '横折折撇', '捺']);
    assert.deepEqual(loadOverlay('務').strokeNames, ['横撇', '点', '横钩', '竖钩', '撇', '撇', '横', '撇', '捺', '横折钩', '撇']);
    assert.deepEqual(loadOverlay('臺').strokeNames, ['横', '竖', '横', '竖', '横折', '横', '点', '横钩', '横', '撇折', '点', '横', '竖', '横']);
    assert.deepEqual(loadOverlay('歷').strokeNames, ['横', '撇', '撇', '横', '竖', '撇', '点', '撇', '横', '竖', '撇', '捺', '竖', '横', '竖', '横']);
    assert.deepEqual(loadOverlay('養').strokeNames.slice(0, 8), ['点', '撇', '横', '横', '竖', '横', '撇', '捺']);
    assert.equal(loadOverlay('葉').strokeNames[8], '竖折');
    assert.equal(loadOverlay('莊').strokeNames[4], '竖弯');
});

test('CharacterStore consumes the packaged overlay without upgrading review status', async () => {
    const glyphManifest = readJson('public/characters/2.0.1/manifest.json');
    const checksums = readJson('public/characters/2.0.1/checksums.json');
    const data = readJson('public/characters/2.0.1/膽.json');
    const overlay = loadOverlay('膽');
    const store = new CharacterStore({
        getOverlay: () => overlay,
        fetchImpl: async url => {
            if (url.endsWith('checksums.json')) return json(checksums);
            if (url.endsWith('manifest.json')) return json(glyphManifest);
            return json(data);
        },
    });
    const record = await store.load('膽');
    assert.equal(record.capability.strokeAvailability, 'complete');
    assert.equal(record.capability.strokeDetails.length, 17);
    assert.ok(record.capability.strokeDetails.every(detail => detail.review === 'provisional'));
    assert.equal(record.overlaySignature.length > 0, true);
});

test('overlay package rejects stale glyph hashes and unlisted datasets', () => {
    const manifest = readJson('public/character-capabilities/v1/manifest.json');
    const stale = structuredClone(manifest);
    stale.characters['膽'].glyphSha256 = 'b'.repeat(64);
    assert.throws(() => validateOverlayPackage({ manifest: stale }), error => error.code === 'OVERLAY_CHARACTER');

    const unknownDataset = structuredClone(manifest);
    unknownDataset.characters['膽'].dataset = 'unknown';
    assert.throws(() => validateOverlayPackage({ manifest: unknownDataset }), error => error.code === 'OVERLAY_CHARACTER');

    const wrongVersion = structuredClone(manifest);
    wrongVersion.glyph.version = '2.0.0';
    assert.throws(() => validateOverlayPackage({ manifest: wrongVersion }), error => error.code === 'OVERLAY_MANIFEST');
});

test('overlay package binding ignores gzip drift and rejects resource set drift', () => {
    const manifest = readJson('public/character-capabilities/v1/manifest.json');
    const glyphManifest = readJson('public/characters/2.0.1/manifest.json');
    assert.equal(manifest.glyph.resourceSetSha256, glyphManifest.resourceSetSha256);

    for (const gzipBytes of [0, glyphManifest.gzipBytes + 1]) {
        assert.doesNotThrow(() => validateOverlayPackage({
            manifest,
            glyphManifest: { ...glyphManifest, gzipBytes },
        }));
    }

    const missingBinding = structuredClone(manifest);
    delete missingBinding.glyph.resourceSetSha256;
    assert.throws(() => validateOverlayPackage({ manifest: missingBinding, glyphManifest }), error => error.code === 'OVERLAY_MANIFEST');

    const changedResourceSet = { ...glyphManifest, resourceSetSha256: 'f'.repeat(64) };
    assert.throws(() => validateOverlayPackage({ manifest, glyphManifest: changedResourceSet }), error => error.code === 'OVERLAY_MANIFEST');
});

test('runtime overlay loader feeds merged names into record.strokeNames', async () => {
    const overlays = new CapabilityOverlays({ fetchImpl: diskFetch });
    const store = new CharacterStore({ fetchImpl: diskFetch, overlays });
    const xue = await store.load('學');
    assert.equal(xue.strokeNames.length, 16);
    assert.deepEqual(xue.strokeNames, loadOverlay('學').strokeNames);
    assert.equal(xue.capability.strokeAvailability, 'complete');
    assert.ok(xue.capability.strokeDetails.every(detail => detail.review === 'provisional'));
    assert.equal(xue.overlaySignature.length > 0, true);

    const ti = await store.load('體');
    assert.equal(ti.strokeNames.length, 23);
    assert.deepEqual(ti.strokeNames, loadOverlay('體').strokeNames);

    // 膽 防回退：仍拿到 17 位，索引 5 为横撇，复核状态不升级。
    const dan = await store.load('膽');
    assert.equal(dan.strokeNames.length, 17);
    assert.equal(dan.strokeNames[5], '横撇');
    assert.ok(dan.capability.strokeDetails.every(detail => detail.review === 'provisional'));
});

test('CharacterStore.load consumes every T-0012 Top 20 overlay from real disk resources', async () => {
    const overlays = new CapabilityOverlays({ fetchImpl: diskFetch });
    const store = new CharacterStore({ fetchImpl: diskFetch, overlays });
    for (const character of tradTop20) {
        const expected = loadOverlay(character);
        const record = await store.load(character);
        assert.equal(record.glyphSha256, expected.glyphSha256, character);
        assert.equal(record.data.strokes.length, expected.strokeCount, character);
        assert.deepEqual(record.strokeNames, expected.strokeNames, character);
        assert.equal(record.capability.strokeAvailability, 'complete', character);
        assert.equal(record.capability.strokeDetails.length, expected.strokeCount, character);
        assert.ok(record.capability.strokeDetails.every(detail => detail.review === 'provisional'), character);
        assert.equal(record.contentReviewed, false, character);
        assert.ok(record.overlaySignature, character);
    }
});

test('CharacterStore.load consumes every T-0014 batch 2 overlay from real disk resources', async () => {
    const overlays = new CapabilityOverlays({ fetchImpl: diskFetch });
    const store = new CharacterStore({ fetchImpl: diskFetch, overlays });
    for (const character of tradBatch2) {
        const expected = loadOverlay(character);
        const record = await store.load(character);
        assert.equal(record.glyphSha256, expected.glyphSha256, character);
        assert.equal(record.data.strokes.length, expected.strokeCount, character);
        assert.deepEqual(record.strokeNames, expected.strokeNames, character);
        assert.equal(record.capability.strokeAvailability, 'complete', character);
        assert.equal(record.capability.strokeDetails.length, expected.strokeCount, character);
        assert.ok(record.capability.strokeDetails.every(detail => detail.review === 'provisional'), character);
        assert.equal(record.capability.readingState, 'resolved', character);
        assert.equal(record.contentReviewed, false, character);
        assert.ok(record.overlaySignature, character);
    }
});

test('CharacterStore.load consumes every T-0015 batch 3 overlay from real disk resources', async () => {
    const overlays = new CapabilityOverlays({ fetchImpl: diskFetch });
    const store = new CharacterStore({ fetchImpl: diskFetch, overlays });
    for (const character of tradBatch3) {
        const expected = loadOverlay(character);
        const record = await store.load(character);
        assert.equal(record.glyphSha256, expected.glyphSha256, character);
        assert.equal(record.data.strokes.length, expected.strokeCount, character);
        assert.deepEqual(record.strokeNames, expected.strokeNames, character);
        assert.equal(record.capability.strokeAvailability, 'complete', character);
        assert.equal(record.capability.strokeDetails.length, expected.strokeCount, character);
        assert.ok(record.capability.strokeDetails.every(detail => detail.review === 'provisional'), character);
        assert.equal(record.capability.readingState, 'resolved', character);
        assert.equal(record.contentReviewed, false, character);
        assert.ok(record.overlaySignature, character);
    }
});

test('CharacterStore.load consumes every T-0016 batch 4 overlay from real disk resources', async () => {
    const overlays = new CapabilityOverlays({ fetchImpl: diskFetch });
    const store = new CharacterStore({ fetchImpl: diskFetch, overlays });
    for (const character of tradBatch4) {
        const expected = loadOverlay(character);
        const record = await store.load(character);
        assert.equal(record.glyphSha256, expected.glyphSha256, character);
        assert.equal(record.data.strokes.length, expected.strokeCount, character);
        assert.deepEqual(record.strokeNames, expected.strokeNames, character);
        assert.equal(record.capability.strokeAvailability, 'complete', character);
        assert.equal(record.capability.strokeDetails.length, expected.strokeCount, character);
        assert.ok(record.capability.strokeDetails.every(detail => detail.review === 'provisional'), character);
        assert.equal(record.capability.readingState, 'resolved', character);
        assert.equal(record.contentReviewed, false, character);
        assert.ok(record.overlaySignature, character);
    }
});

test('CharacterStore.load consumes every T-0017 batch 5 overlay from real disk resources', async () => {
    const overlays = new CapabilityOverlays({ fetchImpl: diskFetch });
    const store = new CharacterStore({ fetchImpl: diskFetch, overlays });
    for (const character of tradBatch5) {
        const expected = loadOverlay(character);
        const record = await store.load(character);
        assert.equal(record.glyphSha256, expected.glyphSha256, character);
        assert.equal(record.data.strokes.length, expected.strokeCount, character);
        assert.deepEqual(record.strokeNames, expected.strokeNames, character);
        assert.equal(record.capability.strokeAvailability, 'complete', character);
        assert.equal(record.capability.strokeDetails.length, expected.strokeCount, character);
        assert.ok(record.capability.strokeDetails.every(detail => detail.review === 'provisional'), character);
        assert.equal(record.capability.readingState, 'resolved', character);
        assert.equal(record.contentReviewed, false, character);
        assert.ok(record.overlaySignature, character);
    }
});

test('CharacterStore.load consumes every T-0018 batch 6 overlay from real disk resources', async () => {
    const overlays = new CapabilityOverlays({ fetchImpl: diskFetch });
    const store = new CharacterStore({ fetchImpl: diskFetch, overlays });
    for (const character of tradBatch6) {
        const expected = loadOverlay(character);
        const record = await store.load(character);
        assert.equal(record.glyphSha256, expected.glyphSha256, character);
        assert.equal(record.data.strokes.length, expected.strokeCount, character);
        assert.deepEqual(record.strokeNames, expected.strokeNames, character);
        assert.equal(record.capability.strokeAvailability, 'complete', character);
        assert.equal(record.capability.strokeDetails.length, expected.strokeCount, character);
        assert.ok(record.capability.strokeDetails.every(detail => detail.review === 'provisional'), character);
        assert.equal(record.capability.readingState, 'resolved', character);
        assert.equal(record.contentReviewed, false, character);
        assert.ok(record.overlaySignature, character);
    }
});

test('CharacterStore.load consumes every T-0019 batch 7 overlay from real disk resources', async () => {
    const overlays = new CapabilityOverlays({ fetchImpl: diskFetch });
    const store = new CharacterStore({ fetchImpl: diskFetch, overlays });
    for (const character of tradBatch7) {
        const expected = loadOverlay(character);
        const record = await store.load(character);
        assert.equal(record.glyphSha256, expected.glyphSha256, character);
        assert.equal(record.data.strokes.length, expected.strokeCount, character);
        assert.deepEqual(record.strokeNames, expected.strokeNames, character);
        assert.equal(record.capability.strokeAvailability, 'complete', character);
        assert.equal(record.capability.strokeDetails.length, expected.strokeCount, character);
        assert.ok(record.capability.strokeDetails.every(detail => detail.review === 'provisional'), character);
        assert.equal(record.capability.readingState, 'resolved', character);
        assert.equal(record.contentReviewed, false, character);
        assert.ok(record.overlaySignature, character);
    }
});

test('end to end: load -> query -> play sends every overlay stroke name to audio.prepare', async () => {
    const { player, prepared, store } = playbackHarness();
    const xue = await store.load('學');
    assert.equal(xue.capability.strokeAvailability, 'complete');
    player.query('學');
    await player.ready;
    player.setSpeech(true);
    await player.play();
    assert.equal(player.status, 'complete');
    assert.deepEqual(prepared, loadOverlay('學').strokeNames);

    prepared.length = 0;
    player.query('體');
    await player.ready;
    await player.play();
    assert.deepEqual(prepared, loadOverlay('體').strokeNames);
    assert.equal(prepared.length, 23);

    prepared.length = 0;
    player.query('膽');
    await player.ready;
    await player.play();
    assert.deepEqual(prepared, loadOverlay('膽').strokeNames);
    assert.equal(prepared.length, 17);
});

test('concurrent loads of one character request the overlay manifest and file once', async () => {
    let manifestCalls = 0;
    let characterCalls = 0;
    const counting = async url => {
        if (url.endsWith('/character-capabilities/v1/manifest.json')) manifestCalls++;
        else if (url.includes('/character-capabilities/v1/characters/')) characterCalls++;
        return diskFetch(url);
    };
    const overlays = new CapabilityOverlays({ fetchImpl: counting });
    const store = new CharacterStore({ fetchImpl: counting, overlays });
    const [first, second] = await Promise.all([store.load('學'), store.load('學')]);
    assert.equal(manifestCalls, 1);
    assert.equal(characterCalls, 1);
    assert.equal(first.overlaySignature, second.overlaySignature);
});

test('two characters complete out of order without borrowing each other names', async () => {
    const xueGate = deferred();
    const shuffled = async url => {
        if (url.includes('/characters/5b78.json')) await xueGate.promise;
        return diskFetch(url);
    };
    const overlays = new CapabilityOverlays({ fetchImpl: shuffled });
    const store = new CharacterStore({ fetchImpl: shuffled, overlays });
    const xue = store.load('學');
    await flush();
    const ti = await store.load('體');
    assert.deepEqual(ti.strokeNames, loadOverlay('體').strokeNames);
    xueGate.resolve();
    const resolved = await xue;
    assert.deepEqual(resolved.strokeNames, loadOverlay('學').strokeNames);
});

test('a timed out overlay request degrades once and succeeds on retry', async () => {
    let failXue = true;
    const flaky = async url => {
        if (failXue && url.includes('/characters/5b78.json')) {
            return new Promise(() => {}); // 永不返回，触发超时
        }
        return diskFetch(url);
    };
    const overlays = new CapabilityOverlays({ fetchImpl: flaky, timeoutMs: 30 });
    const store = new CharacterStore({ fetchImpl: flaky, overlays });
    const degraded = await store.load('學');
    assert.equal(degraded.overlaySignature, null);
    assert.equal(degraded.glyphSha256, null);
    assert.deepEqual(degraded.strokeNames, Array(16).fill(null));

    failXue = false;
    const retried = await store.load('學');
    assert.deepEqual(retried.strokeNames, loadOverlay('學').strokeNames);
    assert.equal(retried.capability.strokeAvailability, 'complete');
});

test('aborting a consumer while the overlay loads leaves the new query intact', async () => {
    const gate = deferred();
    let slow = true;
    const slowXue = async url => {
        if (slow && url.includes('/characters/5b78.json')) await gate.promise;
        return diskFetch(url);
    };
    const overlays = new CapabilityOverlays({ fetchImpl: slowXue });
    const store = new CharacterStore({ fetchImpl: slowXue, overlays });
    const { player } = playbackHarness({ fetchImpl: slowXue, overlays });
    player.query('學');
    await flush();
    player.query('體');
    await player.ready;
    assert.equal(player.entry, '體');
    assert.equal(player.record.strokeNames.length, 23);
    slow = false;
    gate.resolve();
    await flush();
    assert.equal(player.entry, '體');
    assert.deepEqual(player.record.strokeNames, loadOverlay('體').strokeNames);
    await store.load('學');
});

test('overlay changes or disappears while the glyph hash is awaited', async () => {
    const checksums = readJson('public/characters/2.0.1/checksums.json');
    const glyphManifest = readJson('public/characters/2.0.1/manifest.json');
    const data = readJson('public/characters/2.0.1/學.json');
    const original = loadOverlay('學');
    const changed = structuredClone(original);
    changed.strokeNames[0] = '竖';
    changed.strokeNameMeta[0].normalized = '竖';

    for (const scenario of ['changed', 'removed']) {
        let current = original;
        const gate = deferred();
        const fetchImpl = async url => {
            if (url.endsWith('checksums.json')) { await gate.promise; return json(checksums); }
            if (url.endsWith('manifest.json')) return json(glyphManifest);
            return json(data);
        };
        const store = new CharacterStore({ fetchImpl, getOverlay: () => current });
        const loading = store.load('學');
        await flush();
        current = scenario === 'changed' ? changed : null;
        gate.resolve();
        const record = await loading;
        if (scenario === 'changed') {
            assert.equal(record.strokeNames[0], '竖');
            assert.deepEqual(record.strokeNames, changed.strokeNames);
            assert.equal(record.capability.strokeAvailability, 'complete');
        } else {
            assert.equal(record.overlaySignature, null);
            assert.equal(record.glyphSha256, null);
            assert.deepEqual(record.strokeNames, Array(16).fill(null));
            assert.equal(record.capability.strokeAvailability, 'unresolved');
        }
    }
});

test('overlay 404, invalid JSON or stale hash degrade without keeping old overlay names', async () => {
    const variants = {
        404: async url => {
            if (url.includes('/character-capabilities/v1/characters/5b78.json')) return new Response('missing', { status: 404 });
            return diskFetch(url);
        },
        invalid: async url => {
            if (url.includes('/character-capabilities/v1/characters/5b78.json')) {
                return new Response('not json', { headers: { 'content-type': 'application/json' } });
            }
            return diskFetch(url);
        },
        stale: async url => {
            if (url.includes('/character-capabilities/v1/characters/5b78.json')) {
                const stale = readJson('public/character-capabilities/v1/characters/5b78.json');
                stale.glyphSha256 = 'c'.repeat(64);
                return json(stale);
            }
            return diskFetch(url);
        },
    };
    for (const [label, fetchImpl] of Object.entries(variants)) {
        const overlays = new CapabilityOverlays({ fetchImpl });
        const store = new CharacterStore({ fetchImpl, overlays });
        const record = await store.load('學');
        assert.equal(record.overlaySignature, null, label);
        assert.equal(record.glyphSha256, null, label);
        assert.deepEqual(record.strokeNames, Array(16).fill(null), label);
        assert.equal(record.capability.strokeAvailability, 'unresolved', label);
    }
});

test('a cached overlay record is rebuilt without old names when the overlay later fails', async () => {
    let healthy = true;
    const flaky = async url => {
        if (!healthy && url.includes('/character-capabilities/v1/characters/5b78.json')) {
            return new Response('gone', { status: 404 });
        }
        return diskFetch(url);
    };
    const overlays = new CapabilityOverlays({ fetchImpl: flaky });
    const store = new CharacterStore({ fetchImpl: flaky, overlays });
    const first = await store.load('學');
    assert.equal(first.overlaySignature.length > 0, true);

    healthy = false;
    overlays.characters.delete('學'); // 模拟部署期间覆盖层被移除，需要重新请求
    const second = await store.load('學');
    assert.equal(second.overlaySignature, null);
    assert.deepEqual(second.strokeNames, Array(16).fill(null));
});

test('an external AbortError while loading the overlay is not swallowed as a network failure', async () => {
    const aborting = async () => { throw new DOMException('已取消', 'AbortError'); };
    const overlays = new CapabilityOverlays({ fetchImpl: aborting });
    const store = new CharacterStore({ overlays });
    await assert.rejects(overlays.prepare('學'), error => error.name === 'AbortError');
    await assert.rejects(store.prepareOverlay('學'), error => error.name === 'AbortError');
});
