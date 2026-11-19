import { Capacitor } from '@capacitor/core';
import { StrokeAudio } from '../../playback/stroke-audio.js';
import { NativeAudio } from './native-audio.js';

export function createAudioChannel() {
    return Capacitor.isNativePlatform() ? new NativeAudio() : new StrokeAudio();
}
