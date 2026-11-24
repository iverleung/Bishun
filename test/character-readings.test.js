import test from 'node:test';
import assert from 'node:assert/strict';
import { characterReadingCandidates } from '../src/web/character-info.js';
import { validateReadingCatalog } from '../tools/character-capabilities/check-readings.mjs';

test('readings fallback migrates to a provisional canonical-example catalog', () => {
    const { catalog, count } = validateReadingCatalog();
    assert.equal(count, 695);
    assert.equal(catalog.source, 'canonical-example');
    assert.equal(catalog.review, 'provisional');
    assert.equal(catalog.entries['膽'], 'dǎn');
    assert.equal(catalog.entries['侷'], 'jú');
});

test('readings fallback keeps its canonical value and source', () => {
    assert.deepEqual(characterReadingCandidates('膽'), [{ value: 'dǎn', source: 'canonical-example' }]);
    assert.deepEqual(characterReadingCandidates('侷'), [{ value: 'jú', source: 'canonical-example' }]);
});

test('readings catalog rejects malformed values and statuses', () => {
    const { catalog } = validateReadingCatalog();
    assert.throws(() => validateReadingCatalog({ ...catalog, review: 'verified' }), error => error.code === 'READING_CATALOG');
    assert.throws(() => validateReadingCatalog({ ...catalog, entries: { ...catalog.entries, '膽': 'dǎn!' } }), error => error.code === 'READING_CATALOG');
});
