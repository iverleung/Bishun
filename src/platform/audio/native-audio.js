import { registerPlugin } from '@capacitor/core';

const pilots = {
    横: { nativeId: 'heng', duration: 1.5 },
    mù: { nativeId: 'mu', duration: 1 },
};

const phases = new Set(['started', 'ended', 'cancelled', 'failed']);

function stateDetail(event) {
    const detail = event && typeof event === 'object' && 'phase' in event ? event : event?.data;
    if (!detail || !phases.has(detail.phase) || typeof detail.id !== 'string') return null;
    return { id: detail.id, phase: detail.phase };
}

function unavailable(name) {
    return Object.assign(new Error(`原生音频 Pilot 暂未收录“${name}”`), { code: 'STROKE_RECORDING_MISSING' });
}

export class NativeAudio {
    constructor({ bridge = registerPlugin('NativeAudio') } = {}) {
        this.bridge = bridge;
        this.onState = null;
        this.lastState = null;
        if (typeof bridge.addListener === 'function') {
            const pending = bridge.addListener('state', event => {
                const detail = stateDetail(event);
                if (!detail) return;
                this.lastState = detail;
                this.onState?.(detail);
            });
            if (pending && typeof pending.catch === 'function') pending.catch(() => {});
        }
    }

    async unlock() { /* Native playback does not use a Web Audio context. */ }

    async manifest() {
        return new Map([['横', { text: '横', nativeId: 'heng' }]]);
    }

    async prepare(name) {
        const pilot = pilots[name];
        if (!pilot) throw unavailable(name);
        return { ...pilot };
    }

    async prepareRecording(item) {
        const pilot = pilots[item.reading];
        if (!pilot) throw unavailable(item.reading);
        return { ...pilot };
    }

    async preload() { /* Native resources are read only when playback starts. */ }

    async start(recording, { signal }) {
        if (signal.aborted) return;
        const controller = new AbortController();
        const cancel = () => {
            controller.abort();
            void this.bridge.cancel();
        };
        signal.addEventListener('abort', cancel, { once: true });
        try {
            if (!controller.signal.aborted) await this.bridge.play({ id: recording.nativeId });
            if (controller.signal.aborted) await this.bridge.cancel();
        } finally {
            signal.removeEventListener('abort', cancel);
        }
    }

    cancel() {
        void this.bridge.cancel();
    }
}
