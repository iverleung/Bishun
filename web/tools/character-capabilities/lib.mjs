import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { createHash } from 'node:crypto';
import { gzipSync, gunzipSync } from 'node:zlib';
import manifest from '../../public/characters/2.0.1/manifest.json' with { type: 'json' };
import checksums from '../../public/characters/2.0.1/checksums.json' with { type: 'json' };
import readingCatalog from '../../../data/resources/reading-audio-v2-catalog.json' with { type: 'json' };
import strokeCatalog from '../../../data/resources/stroke-audio-catalog.json' with { type: 'json' };
import { createRequire } from 'node:module';

// 依赖由 npm workspaces 提升到仓库根，不能再用相对 node_modules 路径。
const cncharPackage = createRequire(import.meta.url)('cnchar/package.json');
import { v3 } from '../../src/engine/recognition/v3.js';
import { corrections } from '../../src/engine/recognition/corrections.js';
import { characterReadingCandidates, READING_SOURCES } from '../../src/web/character-info.js';
import { buildCharacterCapability, readingState, strokeAvailability } from '../../src/data/character-capability.js';
import { validateOverlayPackage } from './check-overlays.mjs';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');
const BASELINE_PATH = path.join(root, '../docs/验收记录/character-capabilities-baseline-20261124.json.gz');
const SUMMARY_PATH = path.join(root, '../docs/验收记录/character-capabilities-baseline-20261124-summary.json');

const readingAudio = new Map(readingCatalog.items.map(item => [item.reading, item]));
const strokeAudio = new Map(strokeCatalog.items.map(item => [item.text, item]));
const sha256 = text => createHash('sha256').update(text).digest('hex');

function audioFields(name) {
    const item = name ? strokeAudio.get(name) : null;
    return {
        audioId: item?.id ?? null,
        audioReview: item ? 'pending-listening' : 'not-applicable',
    };
}

function readingAudioFields(value) {
    const item = value ? readingAudio.get(value) : null;
    return {
        audioId: item?.id ?? null,
        audioReview: item ? (item.reviewStatus === 'verified' ? 'verified' : 'pending-listening') : 'not-applicable',
    };
}

/**
 * 生成当前实现的逐字能力基线。只读现有字形、v3 合并结果、读音候选与音频目录，
 * 不写仓库，不迁移数据。
 */
export function buildBaseline() {
    const characters = {};
    const { characters: overlayCharacters } = validateOverlayPackage();
    const overlays = new Map(overlayCharacters.map(({ character, overlay }) => [character, overlay]));
    const summary = {
        characters: 0,
        nameCountMismatch: 0,
        strokeNames: { complete: 0, partial: 0, unresolved: 0 },
        readings: { resolved: 0, unresolved: 0, single: 0, multiple: 0, none: 0 },
        audio: { readingCharactersWithAudio: 0, strokeCharactersWithAudio: 0 },
        details: { strokeSlots: 0, knownStrokeSlots: 0, readingCandidates: 0 },
    };

    const chars = Array.from(manifest.characters);
    for (let ordinal = 0; ordinal < chars.length; ordinal += 1) {
        const char = chars[ordinal];
        const strokeCount = manifest.strokeCounts[ordinal];
        const names = v3.getStrokeNames(char);
        // 现有 v3 对 4 个字的 cnchar 名称行短于字形（棻/濛/皙/脩），
        // CharacterStore 会按 NAME_COUNT 拒绝加载。基线保留已知名称并显式标记，
        // 不把“名称行缺失”伪装成完整数据，也不在阶段 1 静默改运行时行为。
        const nameCountMismatch = names.length > 0 && names.length !== strokeCount;
        const dictionaryNames = nameCountMismatch
            ? Array.from({ length: strokeCount }, (_, index) => names[index] ?? null)
            : names;
        const overlay = overlays.get(char);
        const capability = buildCharacterCapability({
            character: char,
            strokeCount,
            dictionaryNames,
            readings: characterReadingCandidates(char),
            overlay,
            glyphSha256: checksums[`${char}.json`] ?? null,
        });

        // 逐笔来源：覆盖层记录保留自身复核来源；历史 correction 是未完成人工复核的合并层。
        for (const detail of capability.strokeDetails) {
            if (!detail.reviewId) detail.source = corrections[char]?.[detail.index] ? 'legacy-correction' : detail.name ? 'cnchar' : 'none';
            Object.assign(detail, audioFields(detail.name));
        }
        for (const detail of capability.readingDetails) {
            Object.assign(detail, readingAudioFields(detail.value));
        }

        const character = {
            glyphSha256: capability.glyphSha256,
            strokeCount,
            nameCountMismatch,
            loadable: !nameCountMismatch,
            strokeAvailability: capability.strokeAvailability,
            strokeDetails: capability.strokeDetails,
            readingState: capability.readingState,
            ambiguity: capability.ambiguity,
            readingDetails: capability.readingDetails,
        };
        characters[char] = character;

        summary.characters += 1;
        if (nameCountMismatch) summary.nameCountMismatch += 1;
        summary.strokeNames[capability.strokeAvailability] += 1;
        summary.readings[capability.readingState] += 1;
        summary.readings[capability.ambiguity] += 1;
        summary.details.strokeSlots += strokeCount;
        summary.details.knownStrokeSlots += capability.strokeDetails.filter(detail => detail.name).length;
        summary.details.readingCandidates += capability.readingDetails.length;
        if (capability.readingDetails.some(detail => detail.audioId)) summary.audio.readingCharactersWithAudio += 1;
        if (capability.strokeDetails.some(detail => detail.audioId)) summary.audio.strokeCharactersWithAudio += 1;
    }

    return {
        schemaVersion: 1,
        glyph: {
            version: manifest.version,
            count: manifest.count,
            resourceSetSha256: manifest.resourceSetSha256,
            manifestSha256: sha256(JSON.stringify(manifest)),
        },
        sourceVersions: {
            cnchar: cncharPackage.version,
            readingAudio: readingCatalog.version,
            strokeAudio: strokeCatalog.version,
        },
        summary,
        characters,
    };
}

export function serializeBaseline(baseline) {
    return `${JSON.stringify(baseline, null, 2)}\n`;
}

export function writeBaseline(baseline, destination = BASELINE_PATH) {
    fs.mkdirSync(path.dirname(destination), { recursive: true });
    // 全量逐字明细约 19 MB；入库用 gzip 保存可审计 JSON，门禁直接读取。
    fs.writeFileSync(destination, gzipSync(Buffer.from(serializeBaseline(baseline), 'utf8'), { level: 9 }));
    const summary = {
        schemaVersion: baseline.schemaVersion,
        glyph: baseline.glyph,
        sourceVersions: baseline.sourceVersions,
        summary: baseline.summary,
        nameCountMismatch: Object.entries(baseline.characters)
            .filter(([, value]) => value.nameCountMismatch)
            .map(([character]) => character),
    };
    fs.writeFileSync(SUMMARY_PATH, `${JSON.stringify(summary, null, 2)}\n`);
    return destination;
}

export function readBaseline(source = BASELINE_PATH) {
    const bytes = fs.readFileSync(source);
    const text = source.endsWith('.gz') ? gunzipSync(bytes).toString('utf8') : bytes.toString('utf8');
    return JSON.parse(text);
}

const approvalFail = (code, message) => {
    const error = new Error(message);
    error.code = code;
    return error;
};

/** 审批与基线都按同一份序列化文本计算哈希，避免 gzip 元数据影响可重放性。 */
export function baselineDigest(baseline) {
    return sha256(serializeBaseline(baseline));
}

/** 兼容方案中的 `strokeNameDetails` 路径与运行时 `strokeDetails` 字段名。 */
function normalizeApprovalField(field) {
    return field.replaceAll('strokeNameDetails[', 'strokeDetails[');
}

function approvalMatches(approval, character, field, before, after) {
    if (approval.character !== character) return false;
    const approvedField = normalizeApprovalField(approval.field);
    const same = (a, b) => JSON.stringify(a) === JSON.stringify(b);
    if (approvedField === field) return same(approval.before, before) && same(approval.after, after);
    if (!field.startsWith(`${approvedField}.`)) return false;
    const leaf = field.slice(approvedField.length + 1);
    if (!approval.before || typeof approval.before !== 'object') return false;
    if (!approval.after || typeof approval.after !== 'object') return false;
    return same(approval.before[leaf], before) && same(approval.after[leaf], after);
}

const AGGREGATE_FIELDS = new Set([
    'loadable',
    'nameCountMismatch',
    'strokeAvailability',
    'strokeDetails.length',
    'readingState',
    'ambiguity',
    'readingDetails.length',
]);
const STROKE_LEAVES = new Set(['name', 'review', 'source', 'audioId', 'audioReview']);
const READING_LEAVES = new Set(['value', 'review', 'source', 'audioId', 'audioReview']);

function isSupportedApprovalField(field) {
    if (field === 'character') return false;
    if (AGGREGATE_FIELDS.has(field)) return true;
    const stroke = field.match(/^strokeDetails\[index=(\d+)\](?:\.([a-zA-Z]+))?$/);
    if (stroke) return stroke[2] == null || STROKE_LEAVES.has(stroke[2]);
    const reading = field.match(/^readingDetails\[value=([^\]]+)\](?:\.([a-zA-Z]+))?$/);
    if (reading) return reading[2] == null || READING_LEAVES.has(reading[2]);
    return false;
}

function validateAudioPair(item, label) {
    if (item.audioId != null && (typeof item.audioId !== 'string' || !item.audioId.trim())) {
        throw approvalFail('SCHEMA_AUDIO', `${label} 的 audioId 必须是非空字符串`);
    }
    if (item.audioId) {
        if (item.audioReview !== 'pending-listening' && item.audioReview !== 'verified') {
            throw approvalFail('SCHEMA_AUDIO', `${label} 有 audioId 时 audioReview 必须是 pending-listening/verified`);
        }
    } else if (item.audioReview !== 'not-applicable') {
        throw approvalFail('SCHEMA_AUDIO', `${label} 无 audioId 时 audioReview 必须是 not-applicable`);
    }
}

function validateStrokeDetail(detail, index, strokeCount, label) {
    if (!detail || typeof detail !== 'object' || Array.isArray(detail)) throw approvalFail('SCHEMA_STROKE', `${label} 必须是对象`);
    if (detail.index !== index || index >= strokeCount) throw approvalFail('SCHEMA_STROKE', `${label} 的 index 必须是 ${index}`);
    if (detail.name != null && (typeof detail.name !== 'string' || !detail.name.trim())) throw approvalFail('SCHEMA_STROKE', `${label} 的 name 必须是非空字符串或 null`);
    if (detail.name == null) {
        if (detail.review !== 'pending') throw approvalFail('SCHEMA_STROKE', `${label} 无名称时 review 必须是 pending`);
    } else if (detail.review !== 'verified' && detail.review !== 'provisional') {
        throw approvalFail('SCHEMA_STROKE', `${label} 有名称时 review 必须是 verified/provisional`);
    }
    if (typeof detail.source !== 'string' || !detail.source.trim()) throw approvalFail('SCHEMA_STROKE', `${label} 缺少 source`);
    validateAudioPair(detail, label);
}

function validateReadingDetail(detail, label) {
    if (!detail || typeof detail !== 'object' || Array.isArray(detail)) throw approvalFail('SCHEMA_READING', `${label} 必须是对象`);
    if (typeof detail.value !== 'string' || !/^[\p{Script=Latin}\p{M}]+$/u.test(detail.value)) throw approvalFail('SCHEMA_READING', `${label} 的 value 必须是合法拼音`);
    if (detail.review !== 'verified' && detail.review !== 'provisional') throw approvalFail('SCHEMA_READING', `${label} 的 review 必须是 verified/provisional`);
    if (typeof detail.source !== 'string' || !READING_SOURCES.has(detail.source)) {
        throw approvalFail('SCHEMA_READING', `${label} 的 source 不在读音来源白名单中`);
    }
    validateAudioPair(detail, label);
}

export function validateCharacterRecord(record, character, label = character) {
    if (!record || typeof record !== 'object' || Array.isArray(record)) throw approvalFail('SCHEMA_RECORD', `${label} 必须是对象`);
    if (!Number.isInteger(record.strokeCount) || record.strokeCount < 1) throw approvalFail('SCHEMA_RECORD', `${label} strokeCount 无效`);
    if (typeof record.glyphSha256 !== 'string' || !/^[0-9a-f]{64}$/i.test(record.glyphSha256)) {
        throw approvalFail('SCHEMA_RECORD', `${label} glyphSha256 必须是 64 位十六进制哈希`);
    }
    if (typeof record.loadable !== 'boolean' || typeof record.nameCountMismatch !== 'boolean') throw approvalFail('SCHEMA_RECORD', `${label} 缺 loadable/nameCountMismatch`);
    if (!Array.isArray(record.strokeDetails) || record.strokeDetails.length !== record.strokeCount) {
        throw approvalFail('SCHEMA_RECORD', `${label} strokeDetails 必须与 strokeCount 等长`);
    }
    record.strokeDetails.forEach((detail, index) => validateStrokeDetail(detail, index, record.strokeCount, `${label} strokeDetails[${index}]`));
    const derivedAvailability = strokeAvailability(record.strokeDetails.map(detail => detail.name));
    if (record.strokeAvailability !== derivedAvailability) throw approvalFail('SCHEMA_RECORD', `${label} strokeAvailability 与名称数组不一致`);
    if (!Array.isArray(record.readingDetails)) throw approvalFail('SCHEMA_RECORD', `${label} 缺少 readingDetails`);
    const values = new Set();
    record.readingDetails.forEach((detail, index) => {
        validateReadingDetail(detail, `${label} readingDetails[${index}]`);
        if (values.has(detail.value)) throw approvalFail('SCHEMA_READING', `${label} 读音 ${detail.value} 重复`);
        values.add(detail.value);
    });
    const derivedReading = readingState(record.readingDetails);
    if (record.readingState !== derivedReading.state || record.ambiguity !== derivedReading.ambiguity) {
        throw approvalFail('SCHEMA_RECORD', `${label} readingState/ambiguity 与候选不一致`);
    }
    return record;
}

export function validateBaselineSchema(baseline, label = '基线') {
    if (!baseline || typeof baseline !== 'object' || Array.isArray(baseline) || !baseline.characters || typeof baseline.characters !== 'object') {
        throw approvalFail('SCHEMA_BASELINE', `${label} 缺少 characters`);
    }
    for (const [character, record] of Object.entries(baseline.characters)) {
        validateCharacterRecord(record, character, `${label} ${character}`);
    }
    return baseline;
}

/**
 * 审批文件必须绑定基线前后哈希、字形清单哈希和数据源版本；
 * 每条变更只按精确字段路径生效，不允许整字放行。
 */
export function validateApprovalDocument(document, baseline, current) {
    if (!document || typeof document !== 'object' || Array.isArray(document)) {
        throw approvalFail('APPROVAL_FORMAT', '审批文件必须是对象');
    }
    for (const key of ['approvalId', 'baselineBeforeSha256', 'baselineAfterSha256', 'glyphManifestSha256']) {
        if (typeof document[key] !== 'string' || !document[key].trim()) {
            throw approvalFail('APPROVAL_FORMAT', `审批文件缺少 ${key}`);
        }
    }
    if (document.baselineBeforeSha256 !== baselineDigest(baseline)) {
        throw approvalFail('APPROVAL_STALE', 'baselineBeforeSha256 与当前基线不一致');
    }
    if (document.baselineAfterSha256 !== baselineDigest(current)) {
        throw approvalFail('APPROVAL_STALE', 'baselineAfterSha256 与当前生成结果不一致');
    }
    const manifestSha256 = current.glyph?.manifestSha256 ?? baseline.glyph?.manifestSha256 ?? null;
    if (document.glyphManifestSha256 !== manifestSha256) {
        throw approvalFail('APPROVAL_STALE', 'glyphManifestSha256 与当前字形清单不一致');
    }
    if (!document.sourceVersions || typeof document.sourceVersions !== 'object' || Array.isArray(document.sourceVersions)) {
        throw approvalFail('APPROVAL_FORMAT', '审批文件缺少 sourceVersions');
    }
    const sourceAliases = { strokeSource: 'strokeAudio' };
    const requiredSources = ['cnchar', 'readingAudio', 'strokeAudio'];
    const suppliedSources = new Map();
    for (const [key, expected] of Object.entries(document.sourceVersions)) {
        const actualKey = sourceAliases[key] ?? key;
        if (!requiredSources.includes(actualKey)) {
            throw approvalFail('APPROVAL_FORMAT', `未知数据源 ${key}`);
        }
        if (suppliedSources.has(actualKey)) {
            throw approvalFail('APPROVAL_FORMAT', `数据源 ${actualKey} 重复声明`);
        }
        if (current.sourceVersions?.[actualKey] !== expected) {
            throw approvalFail('APPROVAL_STALE', `数据源版本 ${key}=${expected} 与当前 ${actualKey}=${current.sourceVersions?.[actualKey]} 不一致`);
        }
        suppliedSources.set(actualKey, expected);
    }
    for (const key of requiredSources) {
        if (!suppliedSources.has(key)) throw approvalFail('APPROVAL_FORMAT', `审批文件缺少数据源版本 ${key}`);
    }

    validateBaselineSchema(current, '当前基线');

    const changes = document.changes ?? document.approvedChanges;
    if (!Array.isArray(changes) || changes.length === 0) {
        throw approvalFail('APPROVAL_FORMAT', '审批文件缺少非空 changes');
    }
    const keys = new Set();
    for (const change of changes) {
        if (!change || typeof change !== 'object' || Array.isArray(change)) {
            throw approvalFail('APPROVAL_FORMAT', 'changes 项必须是对象');
        }
        if (typeof change.character !== 'string' || Array.from(change.character).length !== 1) {
            throw approvalFail('APPROVAL_FORMAT', 'changes.character 必须是单字');
        }
        if (typeof change.field !== 'string' || !change.field.trim()) {
            throw approvalFail('APPROVAL_FORMAT', `缺少 ${change.character} 的 field`);
        }
        const normalizedField = normalizeApprovalField(change.field);
        if (!isSupportedApprovalField(normalizedField)) {
            throw approvalFail('APPROVAL_FORMAT', `${change.character} 的审批路径不受支持：${change.field}`);
        }
        if (!Object.hasOwn(change, 'before') || !Object.hasOwn(change, 'after')) {
            throw approvalFail('APPROVAL_FORMAT', `${change.character} ${change.field} 必须同时声明 before/after`);
        }
        for (const key of ['reason', 'reviewer', 'source']) {
            if (typeof change[key] !== 'string' || !change[key].trim()) {
                throw approvalFail('APPROVAL_FORMAT', `${change.character} ${change.field} 缺少 ${key}`);
            }
        }
        if (change.singleUse !== true) {
            throw approvalFail('APPROVAL_FORMAT', `${change.character} ${change.field} 必须标记 singleUse=true`);
        }
        const key = `${change.character}\u0000${normalizedField}`;
        if (keys.has(key)) throw approvalFail('APPROVAL_FORMAT', `重复审批 ${change.character} ${change.field}`);
        keys.add(key);

        const record = current.characters[change.character];
        if (!record) throw approvalFail('APPROVAL_FORMAT', `${change.character} 不在当前基线中，不能审批`);
        const strokeRecord = normalizedField.match(/^strokeDetails\[index=(\d+)\]$/);
        if (strokeRecord) {
            validateStrokeDetail(change.after, Number(strokeRecord[1]), record.strokeCount, `${change.character} 审批后笔画记录`);
        }
        const readingRecord = normalizedField.match(/^readingDetails\[value=([^\]]+)\]$/);
        if (readingRecord && change.after != null) {
            validateReadingDetail(change.after, `${change.character} 审批后读音记录`);
            if (change.after.value !== readingRecord[1]) {
                throw approvalFail('APPROVAL_FORMAT', `${change.character} ${change.field} 的 after.value 与审批路径不一致`);
            }
        }
    }
    return changes.map(change => ({ ...change, field: normalizeApprovalField(change.field) }));
}

/**
 * 逐字、逐笔、逐读音比较两份基线。返回值中的 issues 是全部变化，
 * 其中 approved=false 的项即未批准回退；changed 只含非回退变化。
 * approvals 可以是直接的 changes 数组（单元测试），也可以是完整审批文件。
 */
export function compareBaselines(baseline, current, approvals = []) {
    const approvalChanges = Array.isArray(approvals)
        ? approvals.map(approval => ({ ...approval, field: normalizeApprovalField(String(approval.field ?? '')) }))
        : validateApprovalDocument(approvals, baseline, current);
    const rank = { unresolved: 0, partial: 1, complete: 2 };
    const same = (a, b) => JSON.stringify(a) === JSON.stringify(b);
    const issues = [];
    const changed = [];
    const add = (character, field, before, after, reason) => {
        const issue = { character, field, before, after, reason };
        if (approvalChanges.some(approval => approvalMatches(approval, character, field, before, after))) {
            issue.approved = true;
        }
        issues.push(issue);
    };

    const baseCharacters = baseline.characters ?? {};
    const currentCharacters = current.characters ?? {};

    for (const character of Object.keys(baseCharacters)) {
        if (!currentCharacters[character]) add(character, 'character', true, false, '基线字符消失');
    }

    for (const [character, now] of Object.entries(currentCharacters)) {
        const before = baseCharacters[character];
        if (!before) {
            changed.push({ character, field: 'character', reason: '新增字符' });
            continue;
        }
        if (before.glyphSha256 !== now.glyphSha256) {
            add(character, 'glyphSha256', before.glyphSha256, now.glyphSha256, '字形哈希变化，逐字复核失效');
        }
        if (before.strokeCount !== now.strokeCount) {
            add(character, 'strokeCount', before.strokeCount, now.strokeCount, '字形笔画数变化');
            continue;
        }
        if (before.loadable !== now.loadable) {
            add(character, 'loadable', before.loadable, now.loadable, '可加载状态变化');
        }
        if (before.nameCountMismatch !== now.nameCountMismatch) {
            add(character, 'nameCountMismatch', before.nameCountMismatch, now.nameCountMismatch, '名称行长度状态变化');
        }
        if (rank[now.strokeAvailability] < rank[before.strokeAvailability]) {
            add(character, 'strokeAvailability', before.strokeAvailability, now.strokeAvailability, '笔画名完整度回退');
        } else if (now.strokeAvailability !== before.strokeAvailability) {
            changed.push({ character, field: 'strokeAvailability', before: before.strokeAvailability, after: now.strokeAvailability });
        }

        const beforeStrokes = before.strokeDetails ?? [];
        const nowStrokes = now.strokeDetails ?? [];
        if (beforeStrokes.length !== nowStrokes.length) {
            add(character, 'strokeDetails.length', beforeStrokes.length, nowStrokes.length, '逐笔明细长度变化');
        } else {
            for (const detail of beforeStrokes) {
                const next = nowStrokes[detail.index];
                const field = `strokeDetails[index=${detail.index}]`;
                if (detail.name && !next?.name) {
                    add(character, `${field}.name`, detail.name, next?.name ?? null, '已有笔画名称丢失');
                } else if (detail.name !== next?.name) {
                    changed.push({ character, field: `${field}.name`, before: detail.name, after: next?.name ?? null });
                }
                if (detail.audioId && !next?.audioId) {
                    add(character, `${field}.audioId`, detail.audioId, next?.audioId ?? null, '已有笔画音频丢失');
                }
                if (detail.audioReview === 'verified' && next?.audioReview !== 'verified') {
                    add(character, `${field}.audioReview`, detail.audioReview, next?.audioReview ?? null, '笔画音频复核状态降级');
                }
                if (detail.review === 'verified' && next?.review !== 'verified') {
                    add(character, `${field}.review`, detail.review, next?.review ?? null, '复核状态降级');
                }
            }
        }

        if (before.readingState === 'resolved' && now.readingState === 'unresolved') {
            add(character, 'readingState', before.readingState, now.readingState, '读音从可用变为未解析');
        }
        if (now.ambiguity !== before.ambiguity) {
            changed.push({ character, field: 'ambiguity', before: before.ambiguity, after: now.ambiguity });
        }

        const beforeReadings = before.readingDetails ?? [];
        const nowReadings = now.readingDetails ?? [];
        if (nowReadings.length < beforeReadings.length) {
            add(character, 'readingDetails.length', beforeReadings.length, nowReadings.length, '读音候选数量减少');
        }
        for (const detail of beforeReadings) {
            const field = `readingDetails[value=${detail.value}]`;
            const next = nowReadings.find(item => item.value === detail.value);
            if (!next) {
                add(character, field, detail, null, '已有读音候选丢失');
                continue;
            }
            if (detail.audioId && !next.audioId) {
                add(character, `${field}.audioId`, detail.audioId, next.audioId, '已有读音音频丢失');
            }
            if (detail.audioReview === 'verified' && next.audioReview !== 'verified') {
                add(character, `${field}.audioReview`, detail.audioReview, next.audioReview, '读音音频复核状态降级');
            }
            if (detail.review === 'verified' && next.review !== 'verified') {
                add(character, `${field}.review`, detail.review, next.review, '读音复核状态降级');
            }
        }
    }

    return {
        changed,
        issues,
        regressions: issues.filter(issue => !issue.approved),
        approved: issues.filter(issue => issue.approved),
    };
}

export { BASELINE_PATH, SUMMARY_PATH, root };
