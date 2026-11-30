import test from 'node:test';
import assert from 'node:assert/strict';
import { characterReadingCandidates, fallbackReadingCandidates } from '../src/web/character-info.js';
import { validateReadingCatalog } from '../tools/character-capabilities/check-readings.mjs';

test('readings fallback upgrades to v1.2.0 while retaining every existing character', () => {
    const { catalog, count } = validateReadingCatalog();
    assert.equal(count, 713);
    assert.equal(catalog.schemaVersion, 1);
    assert.equal(catalog.version, '1.2.0');
    assert.equal(catalog.source, 'canonical-example');
    assert.equal(catalog.review, 'provisional');
    assert.equal(catalog.entries['膽'], 'dǎn');
    assert.equal(catalog.entries['侷'], 'jú');
    assert.equal(catalog.entries['學'], 'xué');
    assert.equal(catalog.entries['體'], 'tǐ');
    assert.deepEqual(catalog.entries['鳥'], ['niǎo', 'diǎo']);
    assert.deepEqual(catalog.entries['長'], ['cháng', 'zhǎng']);
    assert.deepEqual(catalog.entries['風'], ['fēng', 'fěng', 'fèng']);
});

test('readings fallback preserves candidate order and per-candidate sources', () => {
    assert.deepEqual(characterReadingCandidates('膽'), [{ value: 'dǎn', source: 'canonical-example' }]);
    assert.deepEqual(characterReadingCandidates('侷'), [{ value: 'jú', source: 'canonical-example' }]);
    assert.deepEqual(characterReadingCandidates('學'), [{ value: 'xué', source: 'moe-2021' }]);
    assert.deepEqual(characterReadingCandidates('體'), [{ value: 'tǐ', source: 'moe-2021' }]);
    assert.deepEqual(characterReadingCandidates('鳥'), [
        { value: 'niǎo', source: 'moe-2021' },
        { value: 'diǎo', source: 'canonical-example' },
    ]);
    assert.deepEqual(characterReadingCandidates('長'), [
        { value: 'cháng', source: 'moe-2021' },
        { value: 'zhǎng', source: 'canonical-example' },
    ]);
    assert.deepEqual(characterReadingCandidates('風'), [
        { value: 'fēng', source: 'moe-2021' },
        { value: 'fěng', source: 'canonical-example' },
        { value: 'fèng', source: 'moe-2021' },
    ]);
});

test('new common traditional readings are single values with a verifiable provisional source', () => {
    const { catalog } = validateReadingCatalog();
    const additions = {
        '愛': 'ài', '語': 'yǔ', '書': 'shū', '門': 'mén',
        '馬': 'mǎ', '魚': 'yú', '車': 'chē', '東': 'dōng',
        '飛': 'fēi', '雲': 'yún', '電': 'diàn', '龍': 'lóng',
        '龜': 'guī', '鬱': 'yù', '簡': 'jiǎn', '筆': 'bǐ',
    };
    for (const [character, reading] of Object.entries(additions)) {
        assert.equal(catalog.entries[character], reading);
        assert.equal(catalog.entrySources[character], 'moe-2021');
        assert.deepEqual(characterReadingCandidates(character), [{ value: reading, source: 'moe-2021' }]);
    }
});

test('fallback normalizes strings and arrays, broadcasts a shared source and stably deduplicates', () => {
    const catalog = {
        source: 'canonical-example',
        entries: { '龘': ['lǜ', 'lǜ', 'mù'], '愛': 'ài' },
        entrySources: { '龘': ['moe-2021', 'canonical-example', 'moe-2021'] },
    };
    assert.deepEqual(fallbackReadingCandidates('龘', catalog), [
        { value: 'lǜ', source: 'moe-2021' },
        { value: 'mù', source: 'moe-2021' },
    ]);
    assert.deepEqual(fallbackReadingCandidates('愛', catalog), [{ value: 'ài', source: 'canonical-example' }]);
    assert.deepEqual(fallbackReadingCandidates('愛', {
        ...catalog,
        entries: { '愛': ['ài', 'à'] },
        entrySources: { '愛': 'moe-2021' },
    }), [{ value: 'ài', source: 'moe-2021' }, { value: 'à', source: 'moe-2021' }]);
});

test('readings catalog rejects malformed arrays, pinyin, source alignment and unknown sources', () => {
    const { catalog } = validateReadingCatalog();
    const rejected = [
        { ...catalog, review: 'verified' },
        { ...catalog, entries: { ...catalog.entries, '膽': 'dǎn!' } },
        { ...catalog, entries: { ...catalog.entries, '膽': [] } },
        { ...catalog, entries: { ...catalog.entries, '膽': ['dǎn', null] } },
        { ...catalog, entries: { ...catalog.entries, '膽': ['dǎn', 3] } },
        { ...catalog, entrySources: { ...catalog.entrySources, '龘': 'moe-2021' } },
        { ...catalog, entrySources: { ...catalog.entrySources, '膽': 'unknown-source' } },
        { ...catalog, entrySources: { ...catalog.entrySources, '膽': ['moe-2021', 'moe-2021'] } },
        { ...catalog, entrySources: { ...catalog.entrySources, '鳥': ['moe-2021'] } },
    ];
    for (const candidate of rejected) {
        assert.throws(() => validateReadingCatalog(candidate), error => error.code === 'READING_CATALOG');
    }
});

test('runtime rejects an entire malformed fallback row without throwing', () => {
    const malformed = [
        [],
        ['niǎo', ''],
        ['niǎo', '鳥'],
        'niǎo!',
        3,
    ];
    for (const entry of malformed) {
        assert.deepEqual(fallbackReadingCandidates('鳥', {
            source: 'canonical-example', entries: { '鳥': entry },
        }), []);
    }
    for (const entrySources of [
        { '鳥': ['moe-2021'] },
        { '鳥': ['moe-2021', 'unknown-source'] },
        { '鳥': '' },
        { '鳥': null },
    ]) {
        assert.deepEqual(fallbackReadingCandidates('鳥', {
            source: 'canonical-example',
            entries: { '鳥': ['niǎo', 'diǎo'] },
            entrySources,
        }), []);
    }
});
