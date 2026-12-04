import { registerPlugin } from '@capacitor/core';
import strokeCatalog from '../../../../data/resources/stroke-audio-v2-catalog.json' with { type: 'json' };

const strokes = new Map(strokeCatalog.items.map(item => [item.text, item.id]));
const resourceId = /^(?:reading|stroke)-[a-f0-9]{12}$/;
const phases = new Set(['started', 'ended', 'cancelled', 'failed']);

function stateDetail(event) {
    const detail = event && typeof event === 'object' && 'phase' in event ? event : event?.data;
    if (!detail || !phases.has(detail.phase) || typeof detail.id !== 'string') return null;
    return { id: detail.id, phase: detail.phase };
}

function unavailable(name) {
    return Object.assign(new Error(`原生音频暂未收录“${name}”`), { code: 'STROKE_RECORDING_MISSING' });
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
        return new Map(strokeCatalog.items.map(item => [item.text, { text: item.text, nativeId: item.id }]));
    }

    async prepare(name) {
        if (!name) throw Object.assign(new Error('当前笔画名称待核验，暂时无法播报'), { code: 'STROKE_NAME_MISSING' });
        const nativeId = strokes.get(name);
        if (!nativeId) throw unavailable(name);
        return { nativeId };
    }

    async prepareRecording(item) {
        if (!resourceId.test(item?.id)) throw unavailable(item?.reading || '');
        return { nativeId: item.id };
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
        } finally {
            signal.removeEventListener('abort', cancel);
        }
    }

    cancel() {
        void this.bridge.cancel();
    }
}
