// 字符能力层的纯契约：字段级合并、状态聚合与覆盖层校验。
// 这里不读取网络、不访问 DOM，便于构建期基线和运行时共用同一套规则。
// 设计口径见 docs/reviews/20261124-character-capability-plan.md。

export const STROKE_AVAILABILITY = Object.freeze({
    complete: 'complete',
    partial: 'partial',
    unresolved: 'unresolved',
});

export const REVIEW_STATUS = Object.freeze({
    verified: 'verified',
    provisional: 'provisional',
    pending: 'pending',
});

export const AUDIO_REVIEW = Object.freeze({
    pendingListening: 'pending-listening',
    verified: 'verified',
    notApplicable: 'not-applicable',
});

const DECISIONS = new Set(['accepted', 'provisional', 'pending']);
const REVIEWS = new Set(Object.values(REVIEW_STATUS));
const AVAILABILITY = new Set(Object.values(STROKE_AVAILABILITY));
const READING_VALUE = /^[\p{Script=Latin}\p{M}]+$/u;
const GLYPH_SHA256 = /^[0-9a-f]{64}$/i;
const OVERLAY_META_FIELDS = ['index', 'raw', 'normalized', 'decision', 'source', 'review'];

export function isValidGlyphSha256(value) {
    return typeof value === 'string' && GLYPH_SHA256.test(value);
}

const fail = (code, message) => {
    const error = new Error(message);
    error.code = code;
    return error;
};

function assertPlainObject(value, code, message) {
    if (!value || typeof value !== 'object' || Array.isArray(value)) throw fail(code, message);
    const prototype = Object.getPrototypeOf(value);
    if (prototype !== Object.prototype && prototype !== null) {
        throw fail(code, `${message}；不得使用自定义原型`);
    }
}

function assertPlainArray(value, code, message) {
    if (!Array.isArray(value)) throw fail(code, message);
    if (Object.getPrototypeOf(value) !== Array.prototype) {
        throw fail(code, `${message}；不得使用自定义数组原型`);
    }
}

function ownDataValue(object, key, code, message) {
    const descriptor = Object.getOwnPropertyDescriptor(object, key);
    if (!descriptor || !Object.hasOwn(descriptor, 'value')) {
        throw fail(code, `${message} 必须是对象自身的数据属性`);
    }
    return descriptor.value;
}

/**
 * 覆盖层快照：只读取契约使用的自身数据属性，拒绝原型继承、访问器和自定义原型。
 * 运行时缓存签名与纯契约校验必须基于同一份快照，避免 `JSON.stringify` 的
 * `toJSON` / 原型差异形成第二个数据视图。
 */
export function snapshotStrokeOverlay(overlay) {
    if (overlay == null) return null;
    assertPlainObject(overlay, 'OVERLAY_FORMAT', '字符覆盖层必须是对象');
    const glyphSha256 = ownDataValue(overlay, 'glyphSha256', 'OVERLAY_FORMAT', 'glyphSha256');
    const strokeCount = ownDataValue(overlay, 'strokeCount', 'OVERLAY_FORMAT', 'strokeCount');
    const names = ownDataValue(overlay, 'strokeNames', 'OVERLAY_FORMAT', 'strokeNames');
    const status = ownDataValue(overlay, 'strokeNameStatus', 'OVERLAY_FORMAT', 'strokeNameStatus');
    const meta = ownDataValue(overlay, 'strokeNameMeta', 'OVERLAY_FORMAT', 'strokeNameMeta');
    assertPlainArray(names, 'OVERLAY_NAMES', '覆盖层 strokeNames 必须是等长数组');
    assertPlainArray(meta, 'OVERLAY_META', 'strokeNameMeta 必须是数组');

    const namesCopy = [];
    for (let index = 0; index < names.length; index += 1) {
        namesCopy.push(ownDataValue(names, String(index), 'OVERLAY_NAMES', `strokeNames[${index}]`));
    }
    const metaCopy = [];
    for (let index = 0; index < meta.length; index += 1) {
        const item = ownDataValue(meta, String(index), 'OVERLAY_META', `strokeNameMeta[${index}]`);
        assertPlainObject(item, 'OVERLAY_META', `strokeNameMeta[${index}] 必须是普通对象`);
        const copy = {};
        for (const field of OVERLAY_META_FIELDS) {
            copy[field] = ownDataValue(item, field, 'OVERLAY_META', `strokeNameMeta[${index}].${field}`);
        }
        metaCopy.push(Object.freeze(copy));
    }

    Object.freeze(namesCopy);
    Object.freeze(metaCopy);
    return Object.freeze({
        glyphSha256,
        strokeCount,
        strokeNames: namesCopy,
        strokeNameStatus: status,
        strokeNameMeta: metaCopy,
    });
}

export function strokeOverlaySignature(overlay) {
    const snapshot = snapshotStrokeOverlay(overlay);
    return snapshot ? JSON.stringify(snapshot) : null;
}

/** cnchar 末尾偶尔带数字；含 `|` 表示多候选/歧义，不能直接作为教学名称。 */
export function normalizeStrokeName(value) {
    if (typeof value !== 'string') return null;
    const trimmed = value.trim();
    if (!trimmed || trimmed.includes('|')) return null;
    return trimmed.replace(/\d+$/, '') || null;
}

export function strokeAvailability(names) {
    if (!Array.isArray(names) || names.length === 0) return STROKE_AVAILABILITY.unresolved;
    const known = names.filter(Boolean).length;
    if (known === names.length) return STROKE_AVAILABILITY.complete;
    if (known === 0) return STROKE_AVAILABILITY.unresolved;
    return STROKE_AVAILABILITY.partial;
}

export function readingState(details) {
    if (!Array.isArray(details) || details.length === 0) {
        return { state: 'unresolved', ambiguity: 'none' };
    }
    return {
        state: 'resolved',
        ambiguity: details.length === 1 ? 'single' : 'multiple',
    };
}

export function validateStrokeOverlay(overlay, options = {}) {
    return validateOverlaySnapshot(snapshotStrokeOverlay(overlay), options);
}

function validateOverlaySnapshot(overlay, { strokeCount, glyphSha256 } = {}) {
    if (overlay == null) return new Map();
    if (!Number.isInteger(strokeCount) || strokeCount < 1) throw fail('STROKE_COUNT', '笔画数无效');
    if (overlay.strokeCount !== strokeCount) {
        throw fail('STROKE_COUNT', `覆盖层笔画数 ${overlay.strokeCount} 与字形 ${strokeCount} 不一致`);
    }
    if (!isValidGlyphSha256(glyphSha256)) {
        throw fail('GLYPH_HASH', '存在覆盖层时必须提供当前字形哈希');
    }
    if (!isValidGlyphSha256(overlay.glyphSha256) || overlay.glyphSha256 !== glyphSha256) {
        throw fail('GLYPH_HASH', '覆盖层字形哈希与当前字形不一致，逐字复核已失效');
    }
    if (!Array.isArray(overlay.strokeNames) || overlay.strokeNames.length !== strokeCount) {
        throw fail('OVERLAY_NAMES', '覆盖层 strokeNames 必须是等长数组');
    }
    if (!AVAILABILITY.has(overlay.strokeNameStatus)) {
        throw fail('OVERLAY_STATUS', '未知的 strokeNameStatus');
    }
    const derived = strokeAvailability(overlay.strokeNames);
    if (derived !== overlay.strokeNameStatus) {
        throw fail('OVERLAY_STATUS', `strokeNameStatus=${overlay.strokeNameStatus} 与名称数组推导的 ${derived} 不一致`);
    }
    if (!Array.isArray(overlay.strokeNameMeta)) throw fail('OVERLAY_META', 'strokeNameMeta 必须是数组');

    const map = new Map();
    for (const item of overlay.strokeNameMeta) {
        if (!item || typeof item !== 'object' || Array.isArray(item)) throw fail('OVERLAY_META', 'strokeNameMeta 项必须是对象');
        const { index, raw, normalized, decision, source, review } = item;
        if (!Number.isInteger(index) || index < 0 || index >= strokeCount) {
            throw fail('OVERLAY_META', `strokeNameMeta.index=${index} 越界`);
        }
        if (map.has(index)) throw fail('OVERLAY_META', `strokeNameMeta.index=${index} 重复`);
        if (!DECISIONS.has(decision)) throw fail('OVERLAY_META', `未知 decision=${decision}`);
        if (typeof source !== 'string' || !source.trim()) throw fail('OVERLAY_META', `index=${index} 缺少来源`);
        if (typeof raw !== 'string' || !raw.trim()) throw fail('OVERLAY_META', `index=${index} 缺少原始候选`);

        if (decision === 'pending') {
            if (normalized != null) throw fail('OVERLAY_META', `pending 的 index=${index} 必须 normalized=null`);
            if (review != null) throw fail('OVERLAY_META', `pending 的 index=${index} 不得带复核引用`);
            if (overlay.strokeNames[index] != null) throw fail('OVERLAY_META', `pending 的 index=${index} 不得输出名称`);
        } else {
            if (typeof normalized !== 'string' || !normalized.trim()) {
                throw fail('OVERLAY_META', `index=${index} 缺少归一化名称`);
            }
            if (normalizeStrokeName(normalized) !== normalized) {
                throw fail('OVERLAY_META', `index=${index} 的归一化名称无效`);
            }
            if (overlay.strokeNames[index] !== normalized) {
                throw fail('OVERLAY_META', `index=${index} 的名称数组与 meta.normalized 不一致`);
            }
            if (typeof review !== 'string' || !review.trim()) throw fail('OVERLAY_META', `index=${index} 缺少复核引用`);
        }
        map.set(index, { index, raw, normalized: normalized ?? null, decision, source, review: review ?? null });
    }
    return map;
}

/**
 * 逐索引真值表。
 * 字典有效位默认 provisional；只有覆盖层 accepted 才能 verified。
 * pending 不允许用于字典有效位，避免“已存在名称被静默改判”。
 */
export function mergeStrokeNames({ character = '', strokeCount, dictionaryNames = [], overlay, glyphSha256, dictionarySource = 'cnchar' } = {}) {
    if (!Number.isInteger(strokeCount) || strokeCount < 1) throw fail('STROKE_COUNT', '笔画数无效');
    if (!Array.isArray(dictionaryNames) || (dictionaryNames.length !== 0 && dictionaryNames.length !== strokeCount)) {
        throw fail('STROKE_COUNT', '字典名称数组长度必须为 0 或等于笔画数');
    }
    const overlaySnapshot = snapshotStrokeOverlay(overlay);
    const meta = validateOverlaySnapshot(overlaySnapshot, { strokeCount, glyphSha256 });
    const result = [];
    const details = [];

    for (let index = 0; index < strokeCount; index += 1) {
        const dictionaryName = normalizeStrokeName(dictionaryNames[index]);
        const override = meta.get(index);
        const overlayName = overlaySnapshot?.strokeNames[index] ?? null;

        if (dictionaryName) {
            if (override?.decision === 'pending') {
                throw fail('OVERLAY_PENDING', `${character || '该字'}索引 ${index} 的字典名称有效，不允许配置 pending`);
            }
            if (override) {
                result.push(override.normalized);
                details.push({
                    index,
                    name: override.normalized,
                    review: override.decision === 'accepted' ? REVIEW_STATUS.verified : REVIEW_STATUS.provisional,
                    source: override.source,
                    reviewId: override.review,
                });
            } else {
                // 覆盖层是完整最终数组；字典位不要求 meta，但必须原样保留字典名称。
                if (overlaySnapshot && overlayName == null) {
                    throw fail('OVERLAY_NAMES', `${character || '该字'}索引 ${index} 的字典名称不得在覆盖层置空`);
                }
                if (overlaySnapshot && normalizeStrokeName(overlayName) !== dictionaryName) {
                    throw fail('OVERLAY_NAMES', `${character || '该字'}索引 ${index} 的覆盖层名称缺少 meta 记录`);
                }
                result.push(dictionaryName);
                details.push({ index, name: dictionaryName, review: REVIEW_STATUS.provisional, source: dictionarySource, reviewId: null });
            }
            continue;
        }

        if (override && override.decision !== 'pending') {
            result.push(override.normalized);
            details.push({
                index,
                name: override.normalized,
                review: override.decision === 'accepted' ? REVIEW_STATUS.verified : REVIEW_STATUS.provisional,
                source: override.source,
                reviewId: override.review,
            });
        } else {
            if (overlaySnapshot && override == null && overlayName != null) {
                throw fail('OVERLAY_NAMES', `${character || '该字'}索引 ${index} 有名称但没有 meta 记录`);
            }
            result.push(null);
            details.push({
                index,
                name: null,
                review: REVIEW_STATUS.pending,
                source: override?.source ?? 'none',
                reviewId: override?.review ?? null,
            });
        }
    }

    return {
        names: result,
        details,
        availability: strokeAvailability(result),
    };
}

/** 读音候选只保留合法拼音；多候选全部保留，不在这里做教材选音。 */
export function mergeReadings(candidates = []) {
    if (!Array.isArray(candidates)) throw fail('READINGS_FORMAT', '读音候选必须是数组');
    const seen = new Set();
    const details = [];
    for (const candidate of candidates) {
        const isObject = candidate && typeof candidate === 'object' && !Array.isArray(candidate);
        const value = isObject ? candidate.value : candidate;
        const source = isObject && Object.hasOwn(candidate, 'source') ? candidate.source : 'cnchar';
        if (!READING_VALUE.test(value ?? '')) continue;
        if (typeof source !== 'string' || !source.trim()) throw fail('READINGS_SOURCE', '读音来源必须是非空字符串');

        const review = isObject && Object.hasOwn(candidate, 'review') ? candidate.review : REVIEW_STATUS.provisional;
        if (review !== REVIEW_STATUS.verified && review !== REVIEW_STATUS.provisional) {
            throw fail('READINGS_REVIEW', `读音 ${value} 的复核状态必须是 verified/provisional`);
        }
        const audioId = isObject && Object.hasOwn(candidate, 'audioId') ? candidate.audioId : null;
        if (audioId != null && (typeof audioId !== 'string' || !audioId.trim())) {
            throw fail('READINGS_AUDIO', `读音 ${value} 的 audioId 必须是非空字符串`);
        }
        const audioReview = isObject && Object.hasOwn(candidate, 'audioReview')
            ? candidate.audioReview
            : audioId ? AUDIO_REVIEW.pendingListening : AUDIO_REVIEW.notApplicable;
        if (!Object.values(AUDIO_REVIEW).includes(audioReview)) {
            throw fail('READINGS_AUDIO', `读音 ${value} 的 audioReview 无效`);
        }
        if (audioId && audioReview === AUDIO_REVIEW.notApplicable) {
            throw fail('READINGS_AUDIO', `读音 ${value} 有音频时不得标记 not-applicable`);
        }
        if (!audioId && audioReview !== AUDIO_REVIEW.notApplicable) {
            throw fail('READINGS_AUDIO', `读音 ${value} 无音频时 audioReview 必须是 not-applicable`);
        }
        if (seen.has(value)) continue;

        seen.add(value);
        details.push({ value, review, source, audioId, audioReview });
    }
    return { ...readingState(details), details };
}

export function buildCharacterCapability({
    character = '',
    strokeCount,
    dictionaryNames = [],
    readings = [],
    overlay,
    glyphSha256,
    dictionarySource = 'cnchar',
} = {}) {
    const strokes = mergeStrokeNames({ character, strokeCount, dictionaryNames, overlay, glyphSha256, dictionarySource });
    const reading = mergeReadings(readings);
    return {
        schemaVersion: 1,
        character,
        strokeCount,
        glyphSha256: glyphSha256 ?? null,
        strokeNames: strokes.names,
        strokeAvailability: strokes.availability,
        strokeDetails: strokes.details,
        readingState: reading.state,
        ambiguity: reading.ambiguity,
        readingDetails: reading.details,
    };
}
