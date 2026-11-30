// 字符能力覆盖层的运行时加载器：按需拉取稀疏覆盖层，并与同步快照严格分离。
// 契约口径见 docs/reviews/20261124-character-capability-plan.md 第 5 节。
// 设计要点：
// 1. 只有 manifest.characters[char] 存在时才请求逐字文件，避免为 9574 字预取；
// 2. manifest 与逐字文件都去重缓存，同一字符并发只发一次请求；
// 3. prepare() 永远是异步的，get() 只返回已经落地的普通对象快照，Promise 不得进入
//    CharacterStore 的 snapshotStrokeOverlay()；
// 4. 覆盖层自身的加载/超时/格式/校验失败一律降级为“无覆盖层”，但 AbortError 必须继续抛出，
//    以便上层区分“用户换查询”与“覆盖层不可用”。

import { resourceUrl } from './resource-url.js';
import { isValidGlyphSha256, validateStrokeOverlay } from './character-capability.js';

export const capabilityOverlayBase = '/character-capabilities/v1';
const OVERLAY_FILE = /^[\w./-]+$/;

class OverlayError extends Error {
    constructor(code, message) { super(message); this.code = code; }
}

function withSignal(promise, signal) {
    if (!signal) return promise;
    if (signal.aborted) return Promise.reject(new DOMException('已取消', 'AbortError'));
    return new Promise((resolve, reject) => {
        const abort = () => reject(new DOMException('已取消', 'AbortError'));
        signal.addEventListener('abort', abort, { once: true });
        promise.then(resolve, reject).finally(() => signal.removeEventListener('abort', abort));
    });
}

function normalizeManifest(manifest) {
    if (!manifest || typeof manifest !== 'object' || Array.isArray(manifest)) {
        throw new OverlayError('OVERLAY_MANIFEST', '覆盖层清单必须是对象');
    }
    if (manifest.schemaVersion !== 1) throw new OverlayError('OVERLAY_MANIFEST', '覆盖层清单 schemaVersion 必须是 1');
    const characters = manifest.characters;
    if (!characters || typeof characters !== 'object' || Array.isArray(characters)) {
        throw new OverlayError('OVERLAY_MANIFEST', '覆盖层清单 characters 必须是对象');
    }
    for (const [character, entry] of Object.entries(characters)) {
        if (!entry || typeof entry !== 'object' || Array.isArray(entry)) {
            throw new OverlayError('OVERLAY_MANIFEST', `${character} 的清单项必须是对象`);
        }
        const file = entry.file;
        if (typeof file !== 'string' || !OVERLAY_FILE.test(file) || file.split('/').includes('..')) {
            throw new OverlayError('OVERLAY_MANIFEST', `${character}.file 路径无效`);
        }
        if (!Number.isInteger(entry.strokeCount) || entry.strokeCount < 1) {
            throw new OverlayError('OVERLAY_MANIFEST', `${character}.strokeCount 无效`);
        }
        if (!isValidGlyphSha256(entry.glyphSha256)) {
            throw new OverlayError('OVERLAY_MANIFEST', `${character}.glyphSha256 无效`);
        }
    }
    return {
        characters: Object.fromEntries(Object.entries(characters).map(([character, entry]) => [character, Object.freeze({
            file: entry.file,
            strokeCount: entry.strokeCount,
            glyphSha256: entry.glyphSha256,
        })])),
    };
}

export class CapabilityOverlays {
    constructor({ fetchImpl = (...args) => globalThis.fetch(...args), timeoutMs = 3000, basePath } = {}) {
        this.fetch = fetchImpl;
        this.basePath = basePath;
        this.timeoutMs = timeoutMs;
        this.manifestPromise = null;
        this.pending = new Map();
        this.characters = new Map();
    }

    async requestJson(url, immutable = false) {
        const controller = new AbortController();
        let timer;
        let timedOut = false;
        try {
            return await Promise.race([
                (async () => {
                    const response = await this.fetch(url, { signal: controller.signal, cache: immutable ? 'force-cache' : 'no-cache' });
                    if (!response.ok) throw new OverlayError('OVERLAY_HTTP', `覆盖层请求失败（${response.status}）`);
                    if (!response.headers.get('content-type')?.includes('application/json')) {
                        throw new OverlayError('OVERLAY_FORMAT', '覆盖层返回了非 JSON 内容');
                    }
                    return response.json();
                })(),
                new Promise((resolve, reject) => {
                    timer = setTimeout(() => {
                        timedOut = true;
                        reject(new OverlayError('OVERLAY_TIMEOUT', '覆盖层加载超时'));
                        controller.abort();
                    }, this.timeoutMs);
                }),
            ]);
        } catch (error) {
            if (error instanceof OverlayError) throw error;
            // 外部取消必须原样抛回，交给上层区分“用户换查询”和“覆盖层不可用”；
            // 只有内部超时触发的 abort 才按覆盖层失败降级。
            if (!timedOut && error?.name === 'AbortError') throw error;
            throw new OverlayError('OVERLAY_NETWORK', '覆盖层加载失败');
        } finally { clearTimeout(timer); }
    }

    manifest() {
        if (!this.manifestPromise) {
            this.manifestPromise = this.requestJson(resourceUrl(`${capabilityOverlayBase}/manifest.json`, this.basePath))
                .then(normalizeManifest)
                .catch(error => { this.manifestPromise = null; throw error; });
        }
        return this.manifestPromise;
    }

    /** 同步快照：只返回已经校验落地、可安全交给 snapshotStrokeOverlay 的普通对象。 */
    get(char) {
        return this.characters.get(char)?.overlay ?? null;
    }

    async resolveOverlay(char) {
        try {
            const manifest = await this.manifest();
            const entry = manifest.characters[char];
            if (!entry) {
                this.characters.set(char, { overlay: null });
                return null;
            }
            const overlay = await this.requestJson(resourceUrl(`${capabilityOverlayBase}/${entry.file}`, this.basePath), true);
            // 先按清单声明的笔画数与字形哈希做契约校验；与当前字形是否一致仍由 CharacterStore 复核。
            validateStrokeOverlay(overlay, { strokeCount: entry.strokeCount, glyphSha256: entry.glyphSha256 });
            this.characters.set(char, { overlay });
            return overlay;
        } catch (error) {
            if (error?.name === 'AbortError') throw error;
            // 覆盖层自身失败：降级为无覆盖层，且不缓存失败结果，下一轮 load 可重试。
            return null;
        }
    }

    async prepare(char, { signal } = {}) {
        if (signal?.aborted) throw new DOMException('已取消', 'AbortError');
        if (this.characters.has(char)) return this.characters.get(char).overlay;
        if (!this.pending.has(char)) {
            // 共享请求不绑定单个消费者的 signal；取消由每个消费者自己的 withSignal 处理。
            const request = this.resolveOverlay(char).finally(() => this.pending.delete(char));
            this.pending.set(char, request);
        }
        return withSignal(this.pending.get(char), signal);
    }
}

/**
 * 逐笔名称展示：完整度与复核状态正交。
 * 有名称就显示名称，无论 review 是 verified 还是 provisional；
 * 缺名时才区分“名称待核验”，绝不把 complete + provisional 写成“部分暂缺”。
 */
export function strokeNameView(capability, index) {
    const availability = capability?.strokeAvailability ?? 'unresolved';
    const name = capability?.strokeNames?.[index] ?? null;
    if (name) return { text: name, availability, pending: false };
    if (!Number.isInteger(index) || index < 0) return { text: '', availability, pending: false };
    return { text: '名称待核验', availability, pending: true };
}
