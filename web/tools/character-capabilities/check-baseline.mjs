#!/usr/bin/env node
import fs from 'node:fs';
import { BASELINE_PATH, baselineDigest, buildBaseline, compareBaselines, readBaseline, validateBaselineSchema, writeBaseline } from './lib.mjs';

const args = process.argv.slice(2);
const option = name => {
    const index = args.indexOf(name);
    return index >= 0 ? args[index + 1] : null;
};
const baselinePath = option('--baseline') || BASELINE_PATH;
const approvalsPath = option('--approvals');
const shouldWrite = args.includes('--write');
const shouldPrintHashes = args.includes('--print-hashes');

const current = buildBaseline();
try {
    validateBaselineSchema(current, '当前基线');
} catch (error) {
    console.error(`❌ 当前基线 schema 无效：${error.code ?? 'SCHEMA_ERROR'} ${error.message}`);
    process.exit(2);
}

if (shouldWrite) {
    writeBaseline(current, baselinePath);
    console.log(`✅ 已写入基线：${baselinePath}`);
    process.exit(0);
}

if (!fs.existsSync(baselinePath)) {
    console.error(`缺少基线：${baselinePath}\n先运行 npm run capabilities:baseline`);
    process.exit(1);
}

const baseline = readBaseline(baselinePath);
try {
    validateBaselineSchema(baseline, '磁盘基线');
} catch (error) {
    console.error(`❌ 磁盘基线 schema 无效：${error.code ?? 'SCHEMA_ERROR'} ${error.message}`);
    process.exit(2);
}
if (shouldPrintHashes) {
    console.log(`baselineBeforeSha256: ${baselineDigest(baseline)}`);
    console.log(`baselineAfterSha256:  ${baselineDigest(current)}`);
    console.log(`glyphManifestSha256:  ${current.glyph?.manifestSha256 ?? ''}`);
    console.log(`sourceVersions:       ${JSON.stringify(current.sourceVersions)}`);
    process.exit(0);
}

let approvals = [];
if (approvalsPath) {
    try {
        approvals = JSON.parse(fs.readFileSync(approvalsPath, 'utf8'));
    } catch (error) {
        console.error(`❌ 审批文件无法解析：${approvalsPath}\n${error.message}`);
        process.exit(2);
    }
    if (Array.isArray(approvals)) {
        console.error('❌ 审批文件必须是包含 approvalId / 哈希 / sourceVersions 的对象，不能是 changes 数组');
        process.exit(2);
    }
}

let result;
try {
    result = compareBaselines(baseline, current, approvals);
} catch (error) {
    console.error(`❌ 审批文件无效：${error.code ?? 'APPROVAL_ERROR'} ${error.message}`);
    process.exit(2);
}
const { changed, regressions, approved } = result;

console.log(`字符能力基线：${baseline.glyph?.version} / ${Object.keys(baseline.characters ?? {}).length} 字`);
console.log(`当前：${current.summary.characters} 字；笔画 ${current.summary.strokeNames.complete}/${current.summary.strokeNames.partial}/${current.summary.strokeNames.unresolved}，读音 ${current.summary.readings.resolved}/${current.summary.readings.unresolved}`);
console.log(`名称行长度不符：${current.summary.nameCountMismatch}；变更 ${changed.length}；回退 ${regressions.length}；已批准 ${approved.length}`);

for (const issue of regressions.slice(0, 50)) {
    console.log(`❌ ${issue.character} ${issue.field}: ${JSON.stringify(issue.before)} → ${JSON.stringify(issue.after)}（${issue.reason}）`);
}
if (regressions.length > 50) console.log(`… 其余 ${regressions.length - 50} 条省略`);
for (const issue of approved.slice(0, 20)) {
    console.log(`✅ 已批准 ${issue.character} ${issue.field}: ${JSON.stringify(issue.before)} → ${JSON.stringify(issue.after)}`);
}

if (regressions.length) process.exit(1);
console.log('✅ 字符能力门禁通过，无未批准回退');
