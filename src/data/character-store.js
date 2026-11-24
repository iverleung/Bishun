import { characterBase, validateCharacterData, validateCharacterManifest } from './character-data.js';
import { buildCharacterCapability, isValidGlyphSha256, strokeOverlaySignature, snapshotStrokeOverlay } from './character-capability.js';
import { characterReadingCandidates } from '../web/character-info.js';
import { v3 } from '../engine/recognition/v3.js';
import { resourceUrl } from './resource-url.js';

export class ResourceError extends Error {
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

export class CharacterStore {
    constructor({
        fetchImpl = (...args) => globalThis.fetch(...args),
        timeoutMs = 3000,
        getNames = char => v3.getStrokeNames(char),
        getReadings = char => characterReadingCandidates(char),
        getOverlay = () => null,
        basePath,
    } = {}) {
        this.fetch = fetchImpl;
        this.basePath = basePath;
        this.timeoutMs = timeoutMs;
        this.getNames = getNames;
        this.getReadings = getReadings;
        this.getOverlay = getOverlay;
        this.manifestPromise = null;
        this.pending = new Map();
        this.cache = new Map();
    }

    async requestJson(url, immutable = false) {
        const controller = new AbortController();
        let timer;
        try {
            return await Promise.race([
                (async () => {
                    const response = await this.fetch(url, { signal: controller.signal, cache: immutable ? 'force-cache' : 'no-cache' });
                    if (response.status === 503 && response.headers.get('X-Bishun-Offline') === 'missing') throw new ResourceError('OFFLINE_MISSING', '此字未离线保存，请联网后查询');
                    if (!response.ok) throw new ResourceError('HTTP', `资源请求失败（${response.status}）`);
                    if (!response.headers.get('content-type')?.includes('application/json')) {
                        throw new ResourceError('FORMAT', '资源返回了非 JSON 内容');
                    }
                    return response.json();
                })(),
                new Promise((resolve, reject) => {
                    timer = setTimeout(() => {
                        reject(new ResourceError('TIMEOUT', '资源加载超时，请重试'));
                        controller.abort();
                    }, this.timeoutMs);
                })
            ]);
        } catch (error) {
            if (error instanceof ResourceError) throw error;
            if (error instanceof SyntaxError) throw new ResourceError('FORMAT', '字形资源格式无效，请重试');
            throw new ResourceError('NETWORK', '网络连接失败，请检查网络后重试');
        } finally { clearTimeout(timer); }
    }

    manifest() {
        if (!this.manifestPromise) {
            this.manifestPromise = this.requestJson(resourceUrl(`${characterBase}/manifest.json`, this.basePath)).then(manifest => ({ manifest, counts: validateCharacterManifest(manifest) }))
                .catch(error => { this.manifestPromise = null; throw error; });
        }
        return this.manifestPromise;
    }

    async checksums() {
        // 覆盖层复核必须对应当前字形；这里不缓存校验表，避免资源更新后仍用旧哈希放行。
        const checksums = await this.requestJson(resourceUrl(`${characterBase}/checksums.json`, this.basePath));
        if (!checksums || typeof checksums !== 'object' || Array.isArray(checksums)) throw new ResourceError('FORMAT', '字形校验表格式无效');
        return checksums;
    }

    async glyphSha256(char) {
        const checksums = await this.checksums();
        const hash = checksums[`${char}.json`];
        if (!isValidGlyphSha256(hash)) throw new ResourceError('GLYPH_HASH', '字形哈希缺失或无效，覆盖层复核无法验证');
        return hash;
    }

    buildRecord(char, manifest, data, overlay, glyphSha256) {
        validateCharacterData(data);
        const overlaySnapshot = snapshotStrokeOverlay(overlay);
        const names = this.getNames(char);
        if (names.length && names.length !== data.strokes.length) throw new ResourceError('NAME_COUNT', '笔画名称与字形数量不一致');
        const strokeNames = names.length ? names : data.strokes.map(() => null);
        const capability = buildCharacterCapability({
            character: char,
            strokeCount: data.strokes.length,
            dictionaryNames: strokeNames,
            readings: this.getReadings(char),
            overlay: overlaySnapshot,
            glyphSha256,
            dictionarySource: 'merged-runtime',
        });
        const record = {
            character: char,
            version: manifest.version,
            data,
            strokeNames,
            nameStatus: strokeNames.every(Boolean) ? 'dictionary' : 'partial',
            contentReviewed: false,
            glyphSha256: overlaySnapshot ? glyphSha256 : null,
            capability,
            overlaySignature: strokeOverlaySignature(overlaySnapshot),
        };
        this.cache.set(char, record);
        return record;
    }

    async resolveOverlayRecord(char, manifest, data, cached, signal) {
        const initialOverlay = snapshotStrokeOverlay(this.getOverlay(char));
        if (!initialOverlay) {
            if (!cached.overlaySignature) return cached;
            return this.buildRecord(char, manifest, data, null, null);
        }
        const glyphSha256 = await withSignal(this.glyphSha256(char), signal);
        // await 之后必须重新读取覆盖层，不能用在等待前捕获的快照完成最终授权。
        const currentOverlay = snapshotStrokeOverlay(this.getOverlay(char));
        if (!currentOverlay) {
            return this.buildRecord(char, manifest, data, null, null);
        }
        const signature = strokeOverlaySignature(currentOverlay);
        if (cached.overlaySignature === signature && cached.glyphSha256 === glyphSha256) {
            return withSignal(Promise.resolve(cached), signal);
        }
        return withSignal(Promise.resolve(this.buildRecord(char, manifest, data, currentOverlay, glyphSha256)), signal);
    }

    async load(char, { signal } = {}) {
        if (signal?.aborted) throw new DOMException('已取消', 'AbortError');
        if (typeof char !== 'string' || Array.from(char).length !== 1) throw new ResourceError('UNSUPPORTED', '请输入单个汉字');
        const { manifest, counts } = await withSignal(this.manifest(), signal);
        if (!counts.has(char)) throw new ResourceError('UNSUPPORTED', '本站字库暂未收录此字');

        const cached = this.cache.get(char);
        if (cached) return this.resolveOverlayRecord(char, manifest, cached.data, cached, signal);

        if (!this.pending.has(char)) {
            const request = this.requestJson(resourceUrl(`${characterBase}/${encodeURIComponent(char)}.json`, this.basePath), true).then(data => {
                validateCharacterData(data, counts.get(char));
                // 先建立无覆盖层记录，覆盖层在当前调用内统一校验，避免同一轮重复取校验表。
                return this.buildRecord(char, manifest, data, null, null);
            }).finally(() => this.pending.delete(char));
            this.pending.set(char, request);
        }
        // Cancelling one consumer must not cancel a shared request used by another.
        const record = await withSignal(this.pending.get(char), signal);
        return this.resolveOverlayRecord(char, manifest, record.data, record, signal);
    }
}
