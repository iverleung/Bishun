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
    assert.equal(cancelled, 1);
    audio.cancel();
    assert.equal(cancelled, 2);
});
