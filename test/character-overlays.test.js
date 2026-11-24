import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { CharacterStore } from '../src/data/character-store.js';
import { buildCharacterCapability } from '../src/data/character-capability.js';
import { v3 } from '../src/engine/recognition/v3.js';
import { characterReadingCandidates } from '../src/web/character-info.js';
import { loadOverlay, validateOverlayPackage } from '../tools/character-capabilities/check-overlays.mjs';

const root = new URL('../', import.meta.url);
const json = value => new Response(JSON.stringify(value), { headers: { 'content-type': 'application/json' } });
const readJson = relative => JSON.parse(fs.readFileSync(new URL(relative, root), 'utf8'));

test('target overlays bind the current glyph hash and stay provisional', () => {
    const { manifest, characters } = validateOverlayPackage();
    assert.equal(manifest.version, '1.1.0');
    assert.equal(characters.length, 3);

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
    assert.equal(manifest.version, '1.1.0');
    assert.equal(characters.length, 3);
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
