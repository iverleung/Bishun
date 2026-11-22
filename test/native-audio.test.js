import test from 'node:test';
import assert from 'node:assert/strict';
import { NativeAudio } from '../src/platform/audio/native-audio.js';
import { createAudioChannel } from '../src/platform/audio/create-audio-channel.js';
import { StrokeAudio } from '../src/playback/stroke-audio.js';

test('web builds keep the existing Web Audio channel', () => {
    assert.ok(createAudioChannel() instanceof StrokeAudio);
});

test('native pilot exposes only resource IDs and rejects unmapped audio', async () => {
    const calls = [];
    const audio = new NativeAudio({ bridge: { play: async request => { calls.push(request); } } });
    await audio.start(await audio.prepare('横'), { signal: new AbortController().signal });
    await audio.start(await audio.prepareRecording({ reading: 'mù' }), { signal: new AbortController().signal });
    assert.deepEqual(calls, [{ id: 'heng' }, { id: 'mu' }]);
    await assert.rejects(audio.prepare('竖'), /暂未收录/);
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
