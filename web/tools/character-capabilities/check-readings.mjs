#!/usr/bin/env node
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { READING_SOURCES } from '../../src/web/character-info.js';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');
export const READING_CATALOG_PATH = path.join(root, 'src/web/character-readings-fallback.json');
const READING_VALUE = /^[\p{Script=Latin}\p{M}]+$/u;
const fail = (code, message) => {
    const error = new Error(message);
    error.code = code;
    return error;
};

export function validateReadingCatalog(catalog = JSON.parse(fs.readFileSync(READING_CATALOG_PATH, 'utf8'))) {
    if (!catalog || typeof catalog !== 'object' || Array.isArray(catalog)) throw fail('READING_CATALOG', '读音兜底目录必须是对象');
    if (catalog.schemaVersion !== 1) throw fail('READING_CATALOG', '读音兜底目录 schemaVersion 必须是 1');
    if (typeof catalog.version !== 'string' || !catalog.version.trim()) throw fail('READING_CATALOG', '缺少 version');
    if (catalog.source !== 'canonical-example') throw fail('READING_CATALOG', 'source 必须是 canonical-example');
    if (catalog.review !== 'provisional') throw fail('READING_CATALOG', 'review 必须是 provisional');
    if (typeof catalog.license !== 'string' || !catalog.license.trim()) throw fail('READING_CATALOG', '缺少 license');
    if (!catalog.entries || typeof catalog.entries !== 'object' || Array.isArray(catalog.entries)) throw fail('READING_CATALOG', 'entries 必须是对象');
    if (catalog.entrySources != null) {
        if (typeof catalog.entrySources !== 'object' || Array.isArray(catalog.entrySources)) throw fail('READING_CATALOG', 'entrySources 必须是对象');
        for (const [character, source] of Object.entries(catalog.entrySources)) {
            if (!Object.hasOwn(catalog.entries, character)) throw fail('READING_CATALOG', `${character} 的 entrySources 不在 entries 中`);
            const readings = Array.isArray(catalog.entries[character]) ? catalog.entries[character] : [catalog.entries[character]];
            const sources = Array.isArray(source) ? source : [source];
            if (Array.isArray(source) && sources.length !== readings.length) {
                throw fail('READING_CATALOG', `${character} 的 entrySources 必须与读音候选等长`);
            }
            if (sources.some(value => typeof value !== 'string' || !READING_SOURCES.has(value))) {
                throw fail('READING_CATALOG', `${character} 的 entrySources 来源无效或不在白名单中`);
            }
        }
    }

    const count = Object.keys(catalog.entries).length;
    for (const [character, entry] of Object.entries(catalog.entries)) {
        if (!/^\p{Script=Han}$/u.test(character) || Array.from(character).length !== 1) {
            throw fail('READING_CATALOG', `${character} 不是单个汉字`);
        }
        const readings = Array.isArray(entry) ? entry : [entry];
        if (!readings.length || readings.some(reading => typeof reading !== 'string' || !READING_VALUE.test(reading))) {
            throw fail('READING_CATALOG', `${character} 的读音必须是非空合法拼音字符串或数组`);
        }
        if (!Object.hasOwn(catalog.entrySources ?? {}, character) && !READING_SOURCES.has(catalog.source)) {
            throw fail('READING_CATALOG', `${character} 的默认来源不在白名单中`);
        }
    }
    return { catalog, count };
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
    try {
        const { catalog, count } = validateReadingCatalog();
        console.log(`✅ 读音兜底目录 v${catalog.version}：${count} 条，${catalog.review}`);
    } catch (error) {
        console.error(`❌ 读音兜底目录校验失败：${error.code ?? 'READING_ERROR'} ${error.message}`);
        process.exit(1);
    }
}
