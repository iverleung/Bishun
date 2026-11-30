#!/usr/bin/env node
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { isValidGlyphSha256, validateStrokeOverlay } from '../../src/data/character-capability.js';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');
export const OVERLAY_VERSION = '1.0.0';
export const OVERLAY_DIR = path.join(root, 'public/character-capabilities/v1');
export const MANIFEST_PATH = path.join(OVERLAY_DIR, 'manifest.json');
const GLYPH_DIR = path.join(root, 'public/characters/2.0.1');
const fail = (code, message) => {
    const error = new Error(message);
    error.code = code;
    return error;
};

function readJson(file, label) {
    try {
        return JSON.parse(fs.readFileSync(file, 'utf8'));
    } catch (error) {
        throw fail('OVERLAY_JSON', `${label} 无法解析：${error.message}`);
    }
}

function requireString(value, label) {
    if (typeof value !== 'string' || !value.trim()) throw fail('OVERLAY_MANIFEST', `${label} 必须是非空字符串`);
    return value;
}

/**
 * 校验覆盖层清单及其逐字文件。清单只声明稀疏数据，不复制 cnchar 原有名称。
 * 任何缺失、哈希不符、路径越界或契约不合法都 fail-closed。
 */
export function validateOverlayPackage({
    manifest = readJson(MANIFEST_PATH, '覆盖层清单'),
    overlayDir = OVERLAY_DIR,
    glyphManifest = readJson(path.join(GLYPH_DIR, 'manifest.json'), '字形清单'),
    checksums = readJson(path.join(GLYPH_DIR, 'checksums.json'), '字形校验表'),
} = {}) {
    if (!manifest || typeof manifest !== 'object' || Array.isArray(manifest)) throw fail('OVERLAY_MANIFEST', '覆盖层清单必须是对象');
    if (manifest.schemaVersion !== 1) throw fail('OVERLAY_MANIFEST', '覆盖层清单 schemaVersion 必须是 1');
    requireString(manifest.version, '覆盖层清单 version');
    if (!manifest.glyph || manifest.glyph.version !== glyphManifest.version) {
        throw fail('OVERLAY_MANIFEST', '覆盖层清单 glyph.version 与当前字形版本不一致');
    }
    // resourceSetSha256 绑定逐字 checksums，不包含随 zlib 实现漂移的 gzipBytes。
    if (!isValidGlyphSha256(manifest.glyph.resourceSetSha256)
        || manifest.glyph.resourceSetSha256 !== glyphManifest.resourceSetSha256) {
        throw fail('OVERLAY_MANIFEST', '覆盖层清单 glyph.resourceSetSha256 与当前字形内容集不一致');
    }
    if (!Array.isArray(manifest.datasets) || manifest.datasets.length === 0) {
        throw fail('OVERLAY_MANIFEST', '覆盖层清单 datasets 必须是非空数组');
    }
    const datasetIds = new Set();
    for (const [index, dataset] of manifest.datasets.entries()) {
        if (!dataset || typeof dataset !== 'object' || Array.isArray(dataset)) throw fail('OVERLAY_MANIFEST', `datasets[${index}] 必须是对象`);
        requireString(dataset.id, `datasets[${index}].id`);
        requireString(dataset.version, `datasets[${index}].version`);
        requireString(dataset.status, `datasets[${index}].status`);
        if (dataset.status !== 'provisional' && dataset.status !== 'verified') throw fail('OVERLAY_MANIFEST', `datasets[${index}].status 必须是 provisional/verified`);
        if (datasetIds.has(dataset.id)) throw fail('OVERLAY_MANIFEST', `datasets[${index}].id 重复`);
        datasetIds.add(dataset.id);
    }
    if (!manifest.characters || typeof manifest.characters !== 'object' || Array.isArray(manifest.characters)) {
        throw fail('OVERLAY_MANIFEST', '覆盖层清单 characters 必须是对象');
    }

    const counts = new Map(Array.from(glyphManifest.characters, (character, index) => [character, glyphManifest.strokeCounts[index]]));
    const loaded = [];
    for (const [character, entry] of Object.entries(manifest.characters)) {
        if (!/^\p{Script=Han}$/u.test(character) || Array.from(character).length !== 1) {
            throw fail('OVERLAY_CHARACTER', `清单字符 ${character} 不是单个汉字`);
        }
        if (!counts.has(character)) throw fail('OVERLAY_CHARACTER', `清单字符 ${character} 不在当前字形清单内`);
        if (!entry || typeof entry !== 'object' || Array.isArray(entry)) throw fail('OVERLAY_CHARACTER', `${character} 的清单项必须是对象`);
        requireString(entry.file, `${character}.file`);
        if (!Number.isInteger(entry.strokeCount) || entry.strokeCount < 1) throw fail('OVERLAY_CHARACTER', `${character}.strokeCount 无效`);
        if (entry.strokeCount !== counts.get(character)) throw fail('OVERLAY_CHARACTER', `${character}.strokeCount 与字形不一致`);
        if (!isValidGlyphSha256(entry.glyphSha256)) throw fail('OVERLAY_CHARACTER', `${character}.glyphSha256 无效`);
        const currentHash = checksums[`${character}.json`];
        if (!isValidGlyphSha256(currentHash) || entry.glyphSha256 !== currentHash) {
            throw fail('OVERLAY_CHARACTER', `${character}.glyphSha256 与当前字形不一致`);
        }
        requireString(entry.dataset, `${character}.dataset`);
        if (!datasetIds.has(entry.dataset)) throw fail('OVERLAY_CHARACTER', `${character}.dataset 未在 datasets 声明`);

        const file = path.resolve(overlayDir, entry.file);
        if (!file.startsWith(`${path.resolve(overlayDir)}${path.sep}`)) throw fail('OVERLAY_CHARACTER', `${character}.file 越出覆盖层目录`);
        if (!fs.existsSync(file)) throw fail('OVERLAY_CHARACTER', `${character}.file 不存在：${entry.file}`);
        const overlay = readJson(file, `${character} 覆盖层`);
        validateStrokeOverlay(overlay, { strokeCount: entry.strokeCount, glyphSha256: entry.glyphSha256 });
        for (const meta of overlay.strokeNameMeta) {
            if (meta.source !== entry.dataset) throw fail('OVERLAY_CHARACTER', `${character} 索引 ${meta.index} 的来源与 dataset 不一致`);
        }
        loaded.push({ character, entry, overlay });
    }
    return { manifest, characters: loaded };
}

export function loadOverlay(character, { overlayDir = OVERLAY_DIR } = {}) {
    const { characters } = validateOverlayPackage({ overlayDir });
    const item = characters.find(candidate => candidate.character === character);
    return item?.overlay ?? null;
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
    try {
        const { manifest, characters } = validateOverlayPackage();
        console.log(`✅ 覆盖层 v${manifest.version}：${characters.length} 字，数据集 ${manifest.datasets.length} 个`);
        for (const { character, overlay } of characters) {
            console.log(`- ${character}：${overlay.strokeCount} 笔，${overlay.strokeNameStatus}`);
        }
    } catch (error) {
        console.error(`❌ 覆盖层校验失败：${error.code ?? 'OVERLAY_ERROR'} ${error.message}`);
        process.exit(1);
    }
}
