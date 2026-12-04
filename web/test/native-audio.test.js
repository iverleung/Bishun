import test from 'node:test';
import assert from 'node:assert/strict';
import './app-audio-package.test.js';
import { NativeAudio } from '../src/platform/audio/native-audio.js';
import { createAudioChannel } from '../src/platform/audio/create-audio-channel.js';
import { StrokeAudio } from '../src/playback/stroke-audio.js';
import { PlaybackController } from '../src/playback/controller.js';
import readingCatalog from '../../data/resources/reading-audio-v2-catalog.json' with { type: 'json' };
import strokeCatalog from '../../data/resources/stroke-audio-v2-catalog.json' with { type: 'json' };

test('web builds keep the existing Web Audio channel', () => {
    assert.ok(createAudioChannel() instanceof StrokeAudio);
});

test('native maps every catalog entry to an opaque resource ID', async () => {
    const audio = new NativeAudio({ bridge: { play: async () => {} } });
    for (const item of strokeCatalog.items) assert.equal((await audio.prepare(item.text)).nativeId, item.id);
    for (const item of readingCatalog.items) assert.equal((await audio.prepareRecording(item)).nativeId, item.id);
    await assert.rejects(audio.prepare('龘'), /暂未收录/);
    await assert.rejects(audio.prepare(null), error => error.code === 'STROKE_NAME_MISSING' && /待核验/.test(error.message) && !error.message.includes('null'));
    await assert.rejects(audio.prepare(undefined), /待核验/);
});

test('native state events are normalized without exposing audio content', () => {
    let listener;
    const audio = new NativeAudio({ bridge: { addListener: (name, callback) => { listener = callback; return { remove() {} }; } } });
    const events = [];
    audio.onState = state => events.push(state);
    listener({ id: 'mu', phase: 'started' });
    listener({ data: { id: 'heng', phase: 'cancelled' } });
    listener({ id: 'mu', phase: 'unsupported' });
    listener(null);
    assert.deepEqual(events, [{ id: 'mu', phase: 'started' }, { id: 'heng', phase: 'cancelled' }]);
    assert.deepEqual(audio.lastState, { id: 'heng', phase: 'cancelled' });
});

test('native cancellation stops the active native playback without a plaintext fallback', async () => {
    let cancelled = 0;
    let finish;
    const audio = new NativeAudio({ bridge: {
        play: () => new Promise(resolve => { finish = resolve; }),
        cancel: async () => { cancelled++; finish?.(); },
    } });
    const controller = new AbortController();
    const pending = audio.start({ nativeId: 'mu' }, { signal: controller.signal });
    controller.abort();
    await pending;
    // Abort cancels once; a late play() resolution must not cancel again.
    assert.equal(cancelled, 1);
    audio.cancel();
    assert.equal(cancelled, 2);
});

test('native playback of an unnamed traditional glyph warns without null or native calls', async () => {
    const calls = [];
    const audio = new NativeAudio({ bridge: {
        play: async ({ id }) => { calls.push(id); },
        cancel: async () => {},
    } });
    const record = {
        character: '膽',
        data: { strokes: Array(17).fill('path') },
        strokeNames: Array(17).fill(null),
        nameStatus: 'partial',
    };
    const player = new PlaybackController({
        store: { load: async char => { assert.equal(char, '膽'); return record; } },
        animation: { cancel() {}, async animate() {} },
        audio,
        onChange() {},
        wait: async () => {},
    });
    player.query('膽');
    await player.ready;
    player.speechEnabled = true;
    await player.play();

    assert.equal(player.status, 'complete');
    assert.deepEqual(calls, []);
    assert.equal(player.audioWarning, '');
});

test('late resolution from an aborted session does not cancel the next session', async () => {
    const calls = [];
    let finishMu;
    let finishHeng;
    const audio = new NativeAudio({ bridge: {
        play: ({ id }) => {
            calls.push(`play:${id}`);
            return new Promise(resolve => { if (id === 'mu') finishMu = resolve; else finishHeng = resolve; });
        },
        cancel: async () => { calls.push('cancel'); },
    } });
    const first = new AbortController();
    const stale = audio.start({ nativeId: 'mu' }, { signal: first.signal });
    first.abort();
    const second = new AbortController();
    const current = audio.start({ nativeId: 'heng' }, { signal: second.signal });
    finishMu();
    await stale;
    finishHeng();
    await current;
    assert.deepEqual(calls, ['play:mu', 'cancel', 'play:heng']);
});
