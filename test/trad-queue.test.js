import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { buildTradQueue, COMMON_TRADITIONAL } from '../tools/character-capabilities/build-trad-queue.mjs';
import { readBaseline } from '../tools/character-capabilities/lib.mjs';

test('traditional queue follows its fixed priority list and reports exact missing stroke slots', () => {
    const character = COMMON_TRADITIONAL[0];
    const other = COMMON_TRADITIONAL[1];
    const baseline = { characters: {
        [character]: {
            strokeCount: 3,
            strokeAvailability: 'partial',
            readingState: 'resolved',
            strokeDetails: [{ index: 0, name: '撇' }, { index: 1, name: null }, { index: 2, name: null }],
        },
        [other]: {
            strokeCount: 2,
            strokeAvailability: 'unresolved',
            readingState: 'unresolved',
            strokeDetails: [{ index: 0, name: null }, { index: 1, name: null }],
        },
    } };
    const result = buildTradQueue(baseline, '2026-12-01');
    assert.equal(new Set(COMMON_TRADITIONAL).size, COMMON_TRADITIONAL.length);
    assert.deepEqual(result.queue, [
        {
            character,
            unicode: `U+${character.codePointAt(0).toString(16).toUpperCase()}`,
            priority: 1,
            strokeCount: 3,
            strokeAvailability: 'partial',
            readingAvailability: 'resolved',
            missingStrokeIndices: [1, 2],
            review: 'pending',
            reviewScope: ['manual-stroke-source', 'glyph-medians-index-alignment'],
        },
        {
            character: other,
            unicode: `U+${other.codePointAt(0).toString(16).toUpperCase()}`,
            priority: 2,
            strokeCount: 2,
            strokeAvailability: 'unresolved',
            readingAvailability: 'unresolved',
            missingStrokeIndices: [0, 1],
            review: 'pending',
            reviewScope: ['manual-stroke-source', 'glyph-medians-index-alignment'],
        },
    ]);
    assert.equal(result.generatedAt, '2026-12-01');
    assert.equal(result.summary.queued, 2);
    assert.equal(result.summary.missingStrokeSlots, 4);
    assert.equal(result.summary.readingResolved, 1);
    assert.equal(result.summary.readingUnresolved, 1);
});

test('traditional queue excludes complete names and rejects a missing baseline matrix', () => {
    const complete = { characters: Object.fromEntries(COMMON_TRADITIONAL.map(character => [character, {
        strokeCount: 1,
        strokeAvailability: 'complete',
        readingState: 'resolved',
        strokeDetails: [{ index: 0, name: '横' }],
    }])) };
    const result = buildTradQueue(complete);
    assert.equal(result.summary.queued, 0);
    assert.deepEqual(result.queue, []);
    assert.throws(() => buildTradQueue({}), /characters/);
});

test('generated queue removes all T-0012 Top 20 characters with complete baseline names', () => {
    const baseline = readBaseline();
    const queue = JSON.parse(fs.readFileSync(new URL('../docs/验收记录/trad-stroke-review-queue.json', import.meta.url), 'utf8'));
    const queued = new Set(queue.queue.map(item => item.character));
    for (const character of Array.from('愛語書門馬魚車東飛雲電龍龜鬱簡筆鳥長風國')) {
        assert.equal(baseline.characters[character].strokeAvailability, 'complete', character);
        assert.ok(baseline.characters[character].strokeDetails.every(detail => detail.name && detail.review === 'provisional'), character);
        assert.equal(queued.has(character), false, `${character} 不应继续入队`);
    }
});

test('generated queue removes all T-0015 batch 3 characters with complete baseline names and resolved readings', () => {
    const baseline = readBaseline();
    const queue = JSON.parse(fs.readFileSync(new URL('../docs/验收记录/trad-stroke-review-queue.json', import.meta.url), 'utf8'));
    const queued = new Set(queue.queue.map(item => item.character));
    for (const character of Array.from('頭見給兒聲員論義幾認變總結場計資區隊聽達強難設記類據邊規覺術領傳師讓識導爭運聯濟')) {
        assert.equal(baseline.characters[character].strokeAvailability, 'complete', character);
        assert.ok(baseline.characters[character].strokeDetails.every(detail => detail.name && detail.review === 'provisional'), character);
        assert.equal(baseline.characters[character].readingState, 'resolved', character);
        assert.equal(queued.has(character), false, `${character} 不应继续入队`);
    }
    assert.equal(queue.summary.queued, 100);
    assert.equal(queue.summary.missingStrokeSlots, 1491);
});

test('generated queue removes all T-0016 batch 4 characters with complete baseline names and resolved readings', () => {
    const baseline = readBaseline();
    const queue = JSON.parse(fs.readFileSync(new URL('../docs/验收记录/trad-stroke-review-queue.json', import.meta.url), 'utf8'));
    const queued = new Set(queue.queue.map(item => item.character));
    for (const character of Array.from('親議證轉準遠單羅擊連調團價黨級離請際復線滿視須寫稱醫專費盡較僅選紅響雖參眾構節維劃敵陳態興驗責營夠續')) {
        assert.equal(baseline.characters[character].strokeAvailability, 'complete', character);
        assert.ok(baseline.characters[character].strokeDetails.every(detail => detail.name && detail.review === 'provisional'), character);
        assert.equal(baseline.characters[character].readingState, 'resolved', character);
        assert.equal(queued.has(character), false, `${character} 不应继续入队`);
    }
    assert.equal(queue.summary.queued, 100);
    assert.equal(queue.summary.missingStrokeSlots, 1491);
});

test('generated queue removes all T-0017 batch 5 characters with complete baseline names and resolved readings', () => {
    const baseline = readBaseline();
    const queue = JSON.parse(fs.readFileSync(new URL('../docs/验收记录/trad-stroke-review-queue.json', import.meta.url), 'utf8'));
    const queued = new Set(queue.queue.map(item => item.character));
    for (const character of Array.from('講緊黃絕項紀舉殺訴細願錢網熱屬職樂剛獨彈錯試腦預陽繼傷險陸習勞環負樹層漢靜靈協勝階審堅媽劉讀壓銀買懷執亂幫歲優鐵稅陣腳頓')) {
        assert.equal(baseline.characters[character].strokeAvailability, 'complete', character);
        assert.ok(baseline.characters[character].strokeDetails.every(detail => detail.name && detail.review === 'provisional'), character);
        assert.equal(baseline.characters[character].readingState, 'resolved', character);
        assert.equal(queued.has(character), false, `${character} 不应继续入队`);
    }
    assert.equal(queue.summary.queued, 100);
    assert.equal(queue.summary.missingStrokeSlots, 1491);
});

test('generated queue removes all T-0014 batch 2 characters with complete baseline names and resolved readings', () => {
    const baseline = readBaseline();
    const queue = JSON.parse(fs.readFileSync(new URL('../docs/验收记录/trad-stroke-review-queue.json', import.meta.url), 'utf8'));
    const queued = new Set(queue.queue.map(item => item.character));
    for (const character of Array.from('說時來會對這們發後裡麼沒動開現當進點業將間問從實軍無與機應戰')) {
        assert.equal(baseline.characters[character].strokeAvailability, 'complete', character);
        assert.ok(baseline.characters[character].strokeDetails.every(detail => detail.name && detail.review === 'provisional'), character);
        assert.equal(baseline.characters[character].readingState, 'resolved', character);
        assert.equal(queued.has(character), false, `${character} 不应继续入队`);
    }
});
