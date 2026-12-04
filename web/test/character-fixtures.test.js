import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { createHash } from 'node:crypto';
import { CharacterStore } from '../src/data/character-store.js';
import { CapabilityOverlays } from '../src/data/capability-overlays.js';
import { PlaybackController } from '../src/playback/controller.js';
import { validateStrokeOverlay } from '../src/data/character-capability.js';
import { characterReadingCandidates } from '../src/web/character-info.js';
import { readingRecording } from '../src/data/reading-audio.js';
import fixtures from './fixtures/character-capabilities/cap-fixtures.json' with { type: 'json' };
import readingCatalog from '../../data/resources/reading-audio-v2-catalog.json' with { type: 'json' };
import strokeCatalog from '../../data/resources/stroke-audio-v2-catalog.json' with { type: 'json' };

const root = new URL('../', import.meta.url);
const json = value => new Response(JSON.stringify(value), { headers: { 'content-type': 'application/json' } });
const strokeAudio = new Map(strokeCatalog.items.map(item => [item.text, item]));
const readingAudio = new Map(readingCatalog.items.map(item => [item.reading, item]));
const audioCache = new Map();

async function diskFetch(url) {
    const relative = `public${decodeURIComponent(new URL(url, 'http://bishun.test').pathname)}`;
    return json(JSON.parse(fs.readFileSync(new URL(relative, root), 'utf8')));
}

function assertAudio(item, review) {
    assert.ok(item, '音频清单必须能解析出资源项');
    assert.equal(item.reviewStatus, review);
    const key = item.url;
    if (!audioCache.has(key)) {
        const bytes = fs.readFileSync(new URL(`public${item.url}`, root));
        assert.equal(bytes.length, item.bytes);
        assert.equal(createHash('sha256').update(bytes).digest('hex'), item.sha256);
        audioCache.set(key, true);
    }
}

function nullIndices(names) {
    return names.flatMap((name, index) => name == null ? [index] : []);
}

test('versioned fixture catalog contains exactly CAP-F1 through CAP-F6', () => {
    assert.equal(fixtures.schemaVersion, 1);
    assert.equal(fixtures.version, '1.0.0');
    assert.equal(fixtures.runtimeSchemaVersion, 1);
    assert.deepEqual([...fixtures.fixtures.map(fixture => fixture.id), fixtures.invalidOverlayFixture.id],
        ['CAP-F1', 'CAP-F2', 'CAP-F3', 'CAP-F4', 'CAP-F5', 'CAP-F6']);
});

for (const fixture of fixtures.fixtures) {
    test(`${fixture.id} ${fixture.input}: store, overlays, readings and playback match shared expectations`, async () => {
        const expected = fixture.expected;
        const overlays = new CapabilityOverlays({ fetchImpl: diskFetch });
        const store = new CharacterStore({ fetchImpl: diskFetch, overlays });
        const record = await store.load(fixture.input);
        assert.equal(record.capability.schemaVersion, fixtures.runtimeSchemaVersion);
        assert.equal(record.data.strokes.length, expected.strokeCount);
        assert.equal(record.capability.strokeAvailability, expected.strokeAvailability);
        assert.deepEqual(nullIndices(record.strokeNames), expected.nullStrokeIndices);
        assert.deepEqual(characterReadingCandidates(fixture.input).map(item => item.value), expected.readings);
        assert.deepEqual(record.capability.readingDetails.map(item => item.value), expected.readings);
        assert.ok(record.capability.readingDetails.every(item => item.review === expected.readingReview));

        const recordings = expected.readings.map(readingRecording);
        assert.equal(recordings.filter(Boolean).length, expected.readingAudioCount);
        assert.equal(recordings.some(Boolean), expected.readingButtonEnabled);
        for (const recording of recordings.filter(Boolean)) assertAudio(recording, expected.readingAudioReview);

        const expectedPrepared = record.strokeNames.filter(Boolean);
        const actualStrokeAudio = record.strokeNames.map(name => name ? strokeAudio.get(name) : null);
        assert.deepEqual(actualStrokeAudio.flatMap((item, index) => item ? [] : [index]), expected.missingStrokeAudioIndices);
        for (const [index, item] of actualStrokeAudio.entries()) {
            if (item) assertAudio(item, expected.strokeAudioReview);
            else assert.equal(record.strokeNames[index], null);
        }
        for (const detail of record.capability.strokeDetails) {
            if (detail.name) assert.equal(detail.review, expected.strokeReview ?? expected.knownStrokeReview);
            else assert.equal(detail.review, expected.missingStrokeReview);
        }
        if (expected.strokeNameAtIndex5) assert.equal(record.strokeNames[5], expected.strokeNameAtIndex5);
        if (Object.hasOwn(expected, 'teachingReviewed')) {
            assert.equal(record.contentReviewed, expected.teachingReviewed);
            assert.ok(record.capability.strokeDetails.every(detail => detail.review !== 'verified'));
        }

        const prepared = [];
        const animated = [];
        let nameGapWarnings = 0;
        let hadNameGapWarning = false;
        const audio = {
            cancel() {},
            async prepare(name) { prepared.push(name); return { name }; },
            async start() {},
        };
        const animation = { cancel() {}, async animate(item, index) { assert.equal(item, record); animated.push(index); } };
        const player = new PlaybackController({
            store, audio, animation,
            onChange(state) {
                const hasNameGapWarning = state.audioWarning === '部分笔画名称暂缺，已跳过对应语音';
                if (hasNameGapWarning && !hadNameGapWarning) nameGapWarnings += 1;
                hadNameGapWarning = hasNameGapWarning;
            },
            wait: async () => {},
        });
        player.query(fixture.input);
        await player.ready;
        player.setSpeech(true);
        await player.play();
        assert.equal(player.status, expected.playbackStatus);
        assert.deepEqual(prepared, expectedPrepared);
        assert.deepEqual(animated, Array.from({ length: expected.strokeCount }, (_, index) => index));
        assert.equal(nameGapWarnings, expected.nameGapWarnings);
        player.cancel();
    });
}

test('CAP-F6: every synthetic illegal overlay is rejected without a partial runtime snapshot', async () => {
    const invalid = fixtures.invalidOverlayFixture;
    assert.equal(invalid.id, 'CAP-F6');
    assert.deepEqual(invalid.cases.map(item => item.id), [
        'unknown-stroke-name-status', 'duplicate-index', 'out-of-range-index', 'meta-array-contradiction',
    ]);
    for (const item of invalid.cases) {
        assert.throws(() => validateStrokeOverlay(item.overlay, {
            strokeCount: item.overlay.strokeCount,
            glyphSha256: invalid.glyphSha256,
        }), undefined, item.id);
        const manifest = {
            schemaVersion: 1,
            characters: { [invalid.input]: { file: 'characters/synthetic.json', strokeCount: 2, glyphSha256: invalid.glyphSha256 } },
        };
        const overlays = new CapabilityOverlays({
            fetchImpl: async url => json(url.endsWith('/manifest.json') ? manifest : item.overlay),
        });
        assert.equal(await overlays.prepare(invalid.input), null, item.id);
        assert.equal(overlays.get(invalid.input), null, `${item.id}: UI 快照必须保持为空`);
    }
});
