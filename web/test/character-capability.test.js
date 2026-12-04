import test from 'node:test';
import assert from 'node:assert/strict';
import {
    buildCharacterCapability,
    mergeReadings,
    mergeStrokeNames,
    normalizeStrokeName,
    strokeAvailability,
    validateStrokeOverlay,
} from '../src/data/character-capability.js';
import { compareBaselines, baselineDigest, validateCharacterRecord } from '../tools/character-capabilities/lib.mjs';

const HASH_A = 'a'.repeat(64);
const HASH_B = 'b'.repeat(64);

test('stroke names normalize digits and reject ambiguity', () => {
    assert.equal(normalizeStrokeName('横1'), '横');
    assert.equal(normalizeStrokeName(' 竖 '), '竖');
    assert.equal(normalizeStrokeName('横|竖'), null);
    assert.equal(normalizeStrokeName(''), null);
    assert.equal(normalizeStrokeName(null), null);
});

test('dictionary names are provisional, never verified by default', () => {
    const result = mergeStrokeNames({ character: '木', strokeCount: 4, dictionaryNames: ['横', '竖', '撇', '捺'] });
    assert.equal(result.availability, 'complete');
    assert.deepEqual(result.names, ['横', '竖', '撇', '捺']);
    assert.ok(result.details.every(detail => detail.review === 'provisional' && detail.source === 'cnchar'));
});

test('accepted override is verified; provisional override stays provisional', () => {
    const overlay = {
        glyphSha256: HASH_A,
        strokeCount: 2,
        strokeNames: ['横撇', '竖'],
        strokeNameStatus: 'complete',
        strokeNameMeta: [
            { index: 0, raw: '横撇/横钩', normalized: '横撇', decision: 'accepted', source: 'moe-v1', review: 'R-001' },
            { index: 1, raw: '竖', normalized: '竖', decision: 'provisional', source: 'legacy', review: 'R-002' },
        ],
    };
    const result = mergeStrokeNames({ character: '了', strokeCount: 2, dictionaryNames: ['横撇', '竖'], overlay, glyphSha256: HASH_A });
    assert.equal(result.details[0].review, 'verified');
    assert.equal(result.details[0].source, 'moe-v1');
    assert.equal(result.details[1].review, 'provisional');
});

test('pending cannot override a valid dictionary name', () => {
    const overlay = {
        glyphSha256: HASH_A,
        strokeCount: 1,
        strokeNames: [null],
        strokeNameStatus: 'unresolved',
        strokeNameMeta: [{ index: 0, raw: '横撇/横钩', normalized: null, decision: 'pending', source: 'moe-v1', review: null }],
    };
    assert.throws(() => mergeStrokeNames({ character: '了', strokeCount: 1, dictionaryNames: ['横撇'], overlay, glyphSha256: HASH_A }), /不允许配置 pending/);
});

test('missing positions become pending null and partial availability', () => {
    const overlay = {
        glyphSha256: HASH_A,
        strokeCount: 2,
        strokeNames: ['竖', null],
        strokeNameStatus: 'partial',
        strokeNameMeta: [{ index: 0, raw: '竖', normalized: '竖', decision: 'accepted', source: 'moe-v1', review: 'R-001' }],
    };
    const result = mergeStrokeNames({ character: '亟', strokeCount: 2, dictionaryNames: [], overlay, glyphSha256: HASH_A });
    assert.equal(result.availability, 'partial');
    assert.deepEqual(result.names, ['竖', null]);
    assert.equal(result.details[1].review, 'pending');
    assert.equal(result.details[1].source, 'none');
});

test('overlay validation is fail-closed', () => {
    const base = { glyphSha256: HASH_A, strokeCount: 1, strokeNames: ['横'], strokeNameStatus: 'complete', strokeNameMeta: [{ index: 0, raw: '横', normalized: '横', decision: 'accepted', source: 's', review: 'R' }] };
    assert.throws(() => validateStrokeOverlay({ ...base, strokeNameStatus: 'partial' }, { strokeCount: 1, glyphSha256: HASH_A }), /不一致/);
    assert.throws(() => validateStrokeOverlay({ ...base, strokeNames: [] }, { strokeCount: 1, glyphSha256: HASH_A }), /等长数组/);
    assert.throws(() => validateStrokeOverlay({ ...base, strokeNameMeta: [{ ...base.strokeNameMeta[0], index: 1 }] }, { strokeCount: 1, glyphSha256: HASH_A }), /越界/);
    assert.throws(() => validateStrokeOverlay({ ...base, strokeNameMeta: [{ ...base.strokeNameMeta[0], decision: 'pending', normalized: '横' }] }, { strokeCount: 1, glyphSha256: HASH_A }), /normalized=null/);
    assert.throws(() => validateStrokeOverlay({ ...base, glyphSha256: HASH_B }, { strokeCount: 1, glyphSha256: HASH_A }), /哈希/);
    assert.throws(() => validateStrokeOverlay(base, { strokeCount: 1 }), /必须提供当前字形哈希/);
});

test('overlay critical fields must be own data properties', () => {
    const base = {
        glyphSha256: HASH_A,
        strokeCount: 1,
        strokeNames: ['横'],
        strokeNameStatus: 'complete',
        strokeNameMeta: [{ index: 0, raw: '横', normalized: '横', decision: 'accepted', source: 's', review: 'R' }],
    };
    const proto = { glyphSha256: HASH_A };
    const onlyProtoHash = Object.create(proto);
    Object.assign(onlyProtoHash, { strokeCount: 1, strokeNames: ['横'], strokeNameStatus: 'complete', strokeNameMeta: base.strokeNameMeta });
    assert.throws(() => validateStrokeOverlay(onlyProtoHash, { strokeCount: 1, glyphSha256: HASH_A }), /自定义原型/);

    const accessor = { ...base };
    Object.defineProperty(accessor, 'glyphSha256', { get: () => HASH_A, enumerable: true });
    assert.throws(() => validateStrokeOverlay(accessor, { strokeCount: 1, glyphSha256: HASH_A }), /自身的数据属性/);
});

test('overlay arrays cannot use custom prototypes or forged map traversal', () => {
    const meta = [{ index: 0, raw: '撇', normalized: '撇', decision: 'accepted', source: 's', review: 'R' }];
    const base = {
        glyphSha256: HASH_A,
        strokeCount: 1,
        strokeNames: ['撇'],
        strokeNameStatus: 'complete',
        strokeNameMeta: meta,
    };
    const customNames = ['撇'];
    Object.setPrototypeOf(customNames, Object.create(Array.prototype));
    assert.throws(() => validateStrokeOverlay({ ...base, strokeNames: customNames }, { strokeCount: 1, glyphSha256: HASH_A }), /自定义数组原型/);

    const customMeta = [{ ...meta[0] }];
    Object.setPrototypeOf(customMeta, Object.create(Array.prototype));
    assert.throws(() => validateStrokeOverlay({ ...base, strokeNameMeta: customMeta }, { strokeCount: 1, glyphSha256: HASH_A }), /自定义数组原型/);

    const pendingMeta = [{ index: 0, raw: '撇', normalized: null, decision: 'pending', source: 's', review: null }];
    const forged = [pendingMeta[0]];
    forged.map = () => [{ index: 0, raw: '撇', normalized: '撇', decision: 'accepted', source: 's', review: 'R' }];
    assert.throws(() => validateStrokeOverlay({ ...base, strokeNameMeta: forged }, { strokeCount: 1, glyphSha256: HASH_A }), /不得输出名称/);
});

test('readings keep all candidates and separate availability from review', () => {
    const result = mergeReadings([{ value: 'qì', source: 'cnchar' }, { value: 'jí', source: 'cnchar' }, { value: 'qì' }, { value: 'nope!' }]);
    assert.equal(result.state, 'resolved');
    assert.equal(result.ambiguity, 'multiple');
    assert.deepEqual(result.details.map(item => item.value), ['qì', 'jí']);
    assert.ok(result.details.every(item => item.review === 'provisional'));
});

test('empty readings are unresolved with no ambiguity', () => {
    assert.deepEqual(mergeReadings([]), { state: 'unresolved', ambiguity: 'none', details: [] });
});

test('capability aggregates stroke and reading states', () => {
    const capability = buildCharacterCapability({ character: '亟', strokeCount: 2, dictionaryNames: ['竖', null], readings: ['qì', 'jí'] });
    assert.equal(capability.strokeAvailability, 'partial');
    assert.equal(capability.readingState, 'resolved');
    assert.equal(capability.ambiguity, 'multiple');
    assert.equal(capability.strokeNames.length, 2);
    assert.equal(capability.strokeDetails.length, 2);
});

test('gate detects availability regression, lost reading and lost audio', () => {
    const before = { characters: { '木': {
        strokeCount: 4, loadable: true, nameCountMismatch: false, strokeAvailability: 'complete',
        strokeDetails: [{ index: 0, name: '横', review: 'verified', source: 'moe', audioId: 'stroke-a' }],
        readingState: 'resolved', ambiguity: 'single',
        readingDetails: [{ value: 'mù', review: 'verified', source: 'moe', audioId: 'reading-a' }],
    } } };
    const after = { characters: { '木': {
        strokeCount: 4, loadable: true, nameCountMismatch: false, strokeAvailability: 'partial',
        strokeDetails: [{ index: 0, name: null, review: 'pending', source: 'none', audioId: null }],
        readingState: 'unresolved', ambiguity: 'none', readingDetails: [],
    } } };
    const result = compareBaselines(before, after);
    assert.ok(result.regressions.some(issue => issue.field === 'strokeAvailability'));
    assert.ok(result.regressions.some(issue => issue.field === 'strokeDetails[index=0].name'));
    assert.ok(result.regressions.some(issue => issue.field === 'strokeDetails[index=0].audioId'));
    assert.ok(result.regressions.some(issue => issue.field === 'strokeDetails[index=0].review'));
    assert.ok(result.regressions.some(issue => issue.field === 'readingState'));
    assert.ok(result.regressions.some(issue => issue.field === 'readingDetails[value=mù]'));
});

test('approved exact change suppresses only that regression', () => {
    const before = { characters: { '亟': { strokeCount: 2, loadable: true, nameCountMismatch: false, strokeAvailability: 'complete', strokeDetails: [{ index: 0, name: '竖钩', review: 'provisional', source: 'cnchar', audioId: 'a' }], readingState: 'resolved', ambiguity: 'single', readingDetails: [] } } };
    const after = { characters: { '亟': { strokeCount: 2, loadable: true, nameCountMismatch: false, strokeAvailability: 'partial', strokeDetails: [{ index: 0, name: null, review: 'pending', source: 'none', audioId: null }], readingState: 'resolved', ambiguity: 'single', readingDetails: [] } } };
    const approvals = [{ character: '亟', field: 'strokeDetails[index=0].name', before: '竖钩', after: null }];
    const result = compareBaselines(before, after, approvals);
    assert.ok(result.approved.some(issue => issue.field === 'strokeDetails[index=0].name'));
    assert.ok(result.regressions.some(issue => issue.field === 'strokeAvailability'));
    assert.ok(result.regressions.some(issue => issue.field === 'strokeDetails[index=0].audioId'));
});

test('record-level approval covers only leaves inside its declared before/after', () => {
    const before = {
        glyph: { manifestSha256: 'glyph-hash' },
        sourceVersions: { cnchar: '3.2.6', readingAudio: 'v2', strokeAudio: 'v1' },
        characters: { '亟': { glyphSha256: 'a'.repeat(64), strokeCount: 2, loadable: true, nameCountMismatch: false, strokeAvailability: 'partial', strokeDetails: [
            { index: 0, name: '竖钩', review: 'verified', source: 'cnchar', audioId: 'a', audioReview: 'verified' },
            { index: 1, name: '竖', review: 'provisional', source: 'cnchar', audioId: 'b', audioReview: 'pending-listening' },
        ], readingState: 'unresolved', ambiguity: 'none', readingDetails: [] } },
    };
    const after = {
        glyph: { manifestSha256: 'glyph-hash' },
        sourceVersions: { cnchar: '3.2.6', readingAudio: 'v2', strokeAudio: 'v1' },
        characters: { '亟': { glyphSha256: 'a'.repeat(64), strokeCount: 2, loadable: true, nameCountMismatch: false, strokeAvailability: 'unresolved', strokeDetails: [
            { index: 0, name: null, review: 'pending', source: 'none', audioId: null, audioReview: 'not-applicable' },
            { index: 1, name: null, review: 'pending', source: 'none', audioId: null, audioReview: 'not-applicable' },
        ], readingState: 'unresolved', ambiguity: 'none', readingDetails: [] } },
    };
    const approval = {
        approvalId: 'AP-001',
        baselineBeforeSha256: baselineDigest(before),
        baselineAfterSha256: baselineDigest(after),
        glyphManifestSha256: 'glyph-hash',
        sourceVersions: { cnchar: '3.2.6', readingAudio: 'v2', strokeSource: 'v1' },
        changes: [{
            character: '亟',
            field: 'strokeNameDetails[index=0]',
            before: before.characters.亟.strokeDetails[0],
            after: after.characters.亟.strokeDetails[0],
            reason: '测试：仅批准索引 0',
            reviewer: 'R-002',
            source: 'moe-v1',
            singleUse: true,
        }],
    };
    const result = compareBaselines(before, after, approval);
    for (const field of ['name', 'review', 'audioId', 'audioReview']) {
        assert.equal(result.issues.find(issue => issue.field === `strokeDetails[index=0].${field}`).approved, true, field);
    }
    assert.equal(result.issues.find(issue => issue.field === 'strokeDetails[index=1].name').approved, undefined);
});

test('approval document rejects stale baseline hash or source version', () => {
    const before = { glyph: { manifestSha256: 'g1' }, sourceVersions: { cnchar: '3.2.6' }, characters: {} };
    const after = { glyph: { manifestSha256: 'g1' }, sourceVersions: { cnchar: '3.2.6' }, characters: {} };
    const baseDoc = {
        approvalId: 'AP-002',
        baselineBeforeSha256: baselineDigest(before),
        baselineAfterSha256: baselineDigest(after),
        glyphManifestSha256: 'g1',
        sourceVersions: { cnchar: '3.2.6' },
        changes: [{ character: '亟', field: 'strokeDetails[index=0].name', before: 'a', after: null, reason: 'r', reviewer: 'R', source: 's', singleUse: true }],
    };
    assert.throws(() => compareBaselines(before, after, { ...baseDoc, baselineBeforeSha256: 'old' }), /baselineBeforeSha256/);
    assert.throws(() => compareBaselines(before, after, { ...baseDoc, sourceVersions: { cnchar: '3.2.5' } }), /数据源版本|缺少数据源版本/);
});

test('overlay meta may be sparse while dictionary positions inherit names', () => {
    const overlay = {
        glyphSha256: HASH_A,
        strokeCount: 2,
        strokeNames: ['横', '竖钩'],
        strokeNameStatus: 'complete',
        strokeNameMeta: [{ index: 1, raw: '竖钩', normalized: '竖钩', decision: 'accepted', source: 'moe-v1', review: 'R-001' }],
    };
    const result = mergeStrokeNames({ character: '木', strokeCount: 2, dictionaryNames: ['横', null], overlay, glyphSha256: HASH_A });
    assert.deepEqual(result.names, ['横', '竖钩']);
    assert.equal(result.availability, 'complete');
    assert.equal(result.details[0].source, 'cnchar');
    assert.equal(result.details[1].review, 'verified');
});

test('overlay cannot silently replace a dictionary name without meta', () => {
    const overlay = {
        glyphSha256: HASH_A,
        strokeCount: 1,
        strokeNames: ['竖'],
        strokeNameStatus: 'complete',
        strokeNameMeta: [],
    };
    assert.throws(() => mergeStrokeNames({ character: '木', strokeCount: 1, dictionaryNames: ['横'], overlay, glyphSha256: HASH_A }), /缺少 meta/);
});

test('reading candidates preserve explicit review and reject inconsistent audio state', () => {
    const verified = mergeReadings([{ value: 'dǎn', source: 'moe-v1', review: 'verified', audioId: 'reading-a', audioReview: 'verified' }]);
    assert.equal(verified.details[0].review, 'verified');
    assert.equal(verified.details[0].audioReview, 'verified');
    assert.throws(() => mergeReadings([{ value: 'dǎn', review: 'pending' }]), /复核状态/);
    assert.throws(() => mergeReadings([{ value: 'dǎn', audioId: 'a', audioReview: 'not-applicable' }]), /不得标记 not-applicable/);
});

test('duplicate invalid reading candidates still fail closed', () => {
    assert.throws(() => mergeReadings([
        { value: 'dǎn', source: 'cnchar' },
        { value: 'dǎn', review: 'pending', audioId: 'a', audioReview: 'not-applicable' },
    ]), /复核状态/);
    assert.throws(() => mergeReadings([{ value: 'dǎn', audioReview: '' }]), /audioReview/);
    assert.throws(() => mergeReadings([{ value: 'dǎn', audioReview: null }]), /audioReview/);
});

test('gate detects glyph hash changes and schema rejects malformed hashes', () => {
    const make = hash => ({
        glyph: { manifestSha256: 'g1' },
        sourceVersions: { cnchar: '3.2.6', readingAudio: 'v2', strokeAudio: 'v1' },
        characters: { '亟': {
            glyphSha256: hash, strokeCount: 1, loadable: true, nameCountMismatch: false, strokeAvailability: 'complete',
            strokeDetails: [{ index: 0, name: '横', review: 'provisional', source: 'cnchar', audioId: null, audioReview: 'not-applicable' }],
            readingState: 'unresolved', ambiguity: 'none', readingDetails: [],
        } },
    });
    const result = compareBaselines(make('a'.repeat(64)), make('b'.repeat(64)));
    assert.ok(result.regressions.some(issue => issue.field === 'glyphSha256'));
    assert.throws(() => validateCharacterRecord(make('not-a-sha256').characters['亟'], '亟'), /glyphSha256/);
    const doc = {
        approvalId: 'AP-GLYPH',
        baselineBeforeSha256: baselineDigest(make('a'.repeat(64))),
        baselineAfterSha256: baselineDigest(make('b'.repeat(64))),
        glyphManifestSha256: 'g1',
        sourceVersions: { cnchar: '3.2.6', readingAudio: 'v2', strokeAudio: 'v1' },
        changes: [{ character: '亟', field: 'glyphSha256', before: 'a'.repeat(64), after: 'b'.repeat(64), reason: 'r', reviewer: 'R', source: 's', singleUse: true }],
    };
    assert.throws(() => compareBaselines(make('a'.repeat(64)), make('b'.repeat(64)), doc), /审批路径不受支持/);
    const changedCount = make('b'.repeat(64));
    changedCount.characters['亟'].strokeCount = 2;
    const both = compareBaselines(make('a'.repeat(64)), changedCount);
    assert.ok(both.regressions.some(issue => issue.field === 'glyphSha256'));
    assert.ok(both.regressions.some(issue => issue.field === 'strokeCount'));
});

test('gate rejects unavailable aggregate transitions', () => {
    const make = availability => ({ characters: { '木': { strokeCount: 1, loadable: true, nameCountMismatch: false, strokeAvailability: availability, strokeDetails: [{ index: 0, name: availability === 'unresolved' ? null : '横', review: availability === 'unresolved' ? 'pending' : 'provisional', source: availability === 'unresolved' ? 'none' : 'cnchar', audioId: null, audioReview: 'not-applicable' }], readingState: 'unresolved', ambiguity: 'none', readingDetails: [] } } });
    for (const [before, after] of [['partial', 'unresolved'], ['complete', 'unresolved']]) {
        const result = compareBaselines(make(before), make(after));
        assert.ok(result.regressions.some(issue => issue.field === 'strokeAvailability'), `${before}->${after}`);
    }
});

test('approval rejects whole-character path and empty source versions', () => {
    const before = { glyph: { manifestSha256: 'g1' }, sourceVersions: { cnchar: '3.2.6', readingAudio: 'v2', strokeAudio: 'v1' }, characters: {} };
    const after = { glyph: { manifestSha256: 'g1' }, sourceVersions: { cnchar: '3.2.6', readingAudio: 'v2', strokeAudio: 'v1' }, characters: {} };
    const doc = {
        approvalId: 'AP-003',
        baselineBeforeSha256: baselineDigest(before),
        baselineAfterSha256: baselineDigest(after),
        glyphManifestSha256: 'g1',
        sourceVersions: { cnchar: '3.2.6', readingAudio: 'v2', strokeAudio: 'v1' },
        changes: [{ character: '亟', field: 'character', before: true, after: false, reason: 'r', reviewer: 'R', source: 's', singleUse: true }],
    };
    assert.throws(() => compareBaselines(before, after, doc), /审批路径不受支持/);
    assert.throws(() => compareBaselines(before, after, { ...doc, sourceVersions: {} }), /缺少数据源版本/);
});

test('record-level reading approval matches a full candidate deletion', () => {
    const before = {
        glyph: { manifestSha256: 'g1' },
        sourceVersions: { cnchar: '3.2.6', readingAudio: 'v2', strokeAudio: 'v1' },
        characters: { '亟': { glyphSha256: 'a'.repeat(64), strokeCount: 1, loadable: true, nameCountMismatch: false, strokeAvailability: 'complete', strokeDetails: [{ index: 0, name: '横', review: 'provisional', source: 'cnchar', audioId: null, audioReview: 'not-applicable' }], readingState: 'resolved', ambiguity: 'single', readingDetails: [{ value: 'qì', review: 'provisional', source: 'cnchar', audioId: null, audioReview: 'not-applicable' }] } },
    };
    const after = {
        glyph: { manifestSha256: 'g1' },
        sourceVersions: { cnchar: '3.2.6', readingAudio: 'v2', strokeAudio: 'v1' },
        characters: { '亟': { glyphSha256: 'a'.repeat(64), strokeCount: 1, loadable: true, nameCountMismatch: false, strokeAvailability: 'complete', strokeDetails: [{ index: 0, name: '横', review: 'provisional', source: 'cnchar', audioId: null, audioReview: 'not-applicable' }], readingState: 'unresolved', ambiguity: 'none', readingDetails: [] } },
    };
    const doc = {
        approvalId: 'AP-004',
        baselineBeforeSha256: baselineDigest(before),
        baselineAfterSha256: baselineDigest(after),
        glyphManifestSha256: 'g1',
        sourceVersions: { cnchar: '3.2.6', readingAudio: 'v2', strokeAudio: 'v1' },
        changes: [{ character: '亟', field: 'readingDetails[value=qì]', before: before.characters.亟.readingDetails[0], after: null, reason: 'r', reviewer: 'R', source: 's', singleUse: true }],
    };
    const result = compareBaselines(before, after, doc);
    assert.ok(result.approved.some(issue => issue.field === 'readingDetails[value=qì]'));
});

test('approval rejects an invalid record-level after shape', () => {
    const before = { glyph: { manifestSha256: 'g1' }, sourceVersions: { cnchar: '3.2.6', readingAudio: 'v2', strokeAudio: 'v1' }, characters: { '亟': { glyphSha256: 'a'.repeat(64), strokeCount: 1, loadable: true, nameCountMismatch: false, strokeAvailability: 'complete', strokeDetails: [{ index: 0, name: '横', review: 'provisional', source: 'cnchar', audioId: 'a', audioReview: 'verified' }], readingState: 'unresolved', ambiguity: 'none', readingDetails: [] } } };
    const after = sameShape => ({ ...JSON.parse(JSON.stringify(before)), characters: { '亟': { ...JSON.parse(JSON.stringify(before.characters.亟)), strokeDetails: [sameShape] } } });
    const doc = {
        approvalId: 'AP-005',
        baselineBeforeSha256: baselineDigest(before),
        baselineAfterSha256: baselineDigest(after({ index: 0, name: '横', review: 'provisional', source: 'cnchar', audioId: 'a', audioReview: 'not-applicable' })),
        glyphManifestSha256: 'g1',
        sourceVersions: { cnchar: '3.2.6', readingAudio: 'v2', strokeAudio: 'v1' },
        changes: [{ character: '亟', field: 'strokeDetails[index=0]', before: before.characters.亟.strokeDetails[0], after: { index: 0, name: '横', review: 'provisional', source: 'cnchar', audioId: 'a', audioReview: 'not-applicable' }, reason: 'r', reviewer: 'R', source: 's', singleUse: true }],
    };
    assert.throws(() => compareBaselines(before, after({ index: 0, name: '横', review: 'provisional', source: 'cnchar', audioId: 'a', audioReview: 'not-applicable' }), doc), /audioReview/);
});