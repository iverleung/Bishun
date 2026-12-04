#!/usr/bin/env node
import fs from 'node:fs';
import path from 'node:path';
import { createHash } from 'node:crypto';
import { fileURLToPath } from 'node:url';
import { isValidGlyphSha256, validateStrokeOverlay } from '../../src/data/character-capability.js';
import { WEB, CAPACITOR } from '../paths.mjs';

const root = WEB;
const overlayRelative = 'character-capabilities/v1';
const nativeRelatives = [
    `ios/App/App/public/${overlayRelative}`,
    `android/app/src/main/assets/public/${overlayRelative}`,
];
const sha256 = bytes => createHash('sha256').update(bytes).digest('hex');

function readManifest(directory) {
    const file = path.join(directory, 'manifest.json');
    if (!fs.existsSync(file)) throw new Error(`缺少覆盖层清单：${file}`);
    const bytes = fs.readFileSync(file);
    const manifest = JSON.parse(bytes.toString('utf8'));
    if (!manifest || typeof manifest !== 'object' || Array.isArray(manifest) || manifest.schemaVersion !== 1) {
        throw new Error(`覆盖层清单 schemaVersion 无效：${file}`);
    }
    if (typeof manifest.version !== 'string' || !manifest.version.trim()) throw new Error(`覆盖层清单 version 无效：${file}`);
    if (!manifest.characters || typeof manifest.characters !== 'object' || Array.isArray(manifest.characters)) {
        throw new Error(`覆盖层清单 characters 无效：${file}`);
    }
    return { manifest, bytes };
}

function sourceFiles(sourceDirectory) {
    const { manifest, bytes } = readManifest(sourceDirectory);
    const files = [{ relative: 'manifest.json', bytes }];
    const seen = new Set(files.map(file => file.relative));
    for (const [character, entry] of Object.entries(manifest.characters)) {
        if (!entry || typeof entry !== 'object' || Array.isArray(entry) || typeof entry.file !== 'string'
            || !Number.isInteger(entry.strokeCount) || entry.strokeCount < 1 || !isValidGlyphSha256(entry.glyphSha256)) {
            throw new Error(`源码覆盖层清单项无效：${character}`);
        }
        const absolute = path.resolve(sourceDirectory, entry.file);
        if (!absolute.startsWith(`${path.resolve(sourceDirectory)}${path.sep}`) || seen.has(entry.file)) {
            throw new Error(`源码覆盖层路径越界或重复：${character} ${entry.file}`);
        }
        if (!fs.existsSync(absolute) || !fs.statSync(absolute).isFile()) throw new Error(`源码逐字文件缺失：${absolute}`);
        const overlay = JSON.parse(fs.readFileSync(absolute, 'utf8'));
        validateStrokeOverlay(overlay, { strokeCount: entry.strokeCount, glyphSha256: entry.glyphSha256 });
        seen.add(entry.file);
        files.push({ relative: entry.file, bytes: fs.readFileSync(absolute) });
    }
    return { manifest, files };
}

function compareDirectory(source, targetDirectory, label) {
    const failures = [];
    let target;
    try { target = readManifest(targetDirectory); }
    catch (error) { return { failures: [`${label}: ${error.message}`], files: 0 }; }
    if (target.manifest.schemaVersion !== source.manifest.schemaVersion) {
        failures.push(`${label}: schemaVersion 漂移（${target.manifest.schemaVersion} != ${source.manifest.schemaVersion}）`);
    }
    if (target.manifest.version !== source.manifest.version) {
        failures.push(`${label}: version 漂移（${target.manifest.version} != ${source.manifest.version}）`);
    }
    for (const expected of source.files) {
        const targetFile = path.resolve(targetDirectory, expected.relative);
        if (!targetFile.startsWith(`${path.resolve(targetDirectory)}${path.sep}`)) {
            failures.push(`${label}: 文件路径越界：${expected.relative}`);
            continue;
        }
        if (!fs.existsSync(targetFile) || !fs.statSync(targetFile).isFile()) {
            failures.push(`${label}: 缺少逐字文件：${expected.relative}`);
            continue;
        }
        const actual = fs.readFileSync(targetFile);
        if (sha256(actual) !== sha256(expected.bytes)) {
            failures.push(`${label}: SHA-256 不一致：${expected.relative}`);
        }
    }
    return { failures, files: source.files.length };
}

/** 返回全部问题而不提前放行；调用方必须检查 failures 是否为空。 */
export function checkCapabilityPackages({ rootDirectory = root, nativeRootDirectory = CAPACITOR, requireNative = false } = {}) {
    const sourceDirectory = path.join(rootDirectory, 'public', overlayRelative);
    const failures = [];
    const checked = [];
    const missingNative = [];
    let source;
    try { source = sourceFiles(sourceDirectory); }
    catch (error) { return { failures: [`source: ${error.message}`], checked, missingNative }; }

    const targets = [{ relative: `dist-app/${overlayRelative}`, required: true, native: false }];
    for (const relative of nativeRelatives) {
        const exists = fs.existsSync(path.join(nativeRootDirectory, relative));
        if (!exists) missingNative.push(relative);
        targets.push({ relative, required: requireNative, native: true, exists });
    }
    for (const target of targets) {
        const directory = path.join(rootDirectory, target.relative);
        if (!fs.existsSync(directory)) {
            if (target.required) failures.push(`${target.relative}: 覆盖层目录不存在，请先构建或 cap sync`);
            continue;
        }
        const result = compareDirectory(source, directory, target.relative);
        failures.push(...result.failures);
        checked.push({ directory: target.relative, files: result.files, native: target.native });
    }
    return { failures, checked, missingNative, schemaVersion: source.manifest.schemaVersion, version: source.manifest.version };
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
    const unknown = process.argv.slice(2).filter(argument => argument !== '--require-native');
    const result = unknown.length
        ? { failures: [`未知参数：${unknown.join(', ')}`], checked: [], missingNative: [] }
        : checkCapabilityPackages({ requireNative: process.argv.includes('--require-native') });
    for (const item of result.checked) {
        console.log(`PASS: ${item.directory} schemaVersion=${result.schemaVersion} version=${result.version}，${item.files} 个文件 SHA-256 一致`);
    }
    for (const relative of result.missingNative) {
        console.log(`NATIVE NOT SYNCED: ${relative}（目录不存在；--require-native 可强制失败）`);
    }
    if (result.failures.length) {
        console.error(result.failures.map(failure => `FAIL: ${failure}`).join('\n'));
        process.exitCode = 1;
    } else {
        console.log(`PASS: ${result.checked.length} 个覆盖层包一致；${result.missingNative.length} 个原生目录未同步。`);
    }
}
