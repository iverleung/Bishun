import cnchar from 'cnchar';
import order from 'cnchar-order';
import { corrections } from './corrections.js';

cnchar.use(order);
const cache = new Map();
const rawCache = new Map();

/** 仅 cnchar 原始名称，不含 corrections；用于构建期基线与来源判定。 */
export function rawStrokeNames(char) {
    if (typeof char !== 'string' || Array.from(char).length !== 1) return [];
    if (rawCache.has(char)) return rawCache.get(char).slice();
    let names = [];
    try {
        const result = cnchar.stroke(char, 'order', 'name');
        if (Array.isArray(result?.[0])) {
            names = result[0].map(name => {
                // Unknown/ambiguous entries must not silently become teaching answers.
                if (typeof name !== 'string' || name.includes('|')) return null;
                return name.replace(/\d+$/, '') || null;
            });
        }
    } catch (error) {
        console.error('❌ 笔画名称查询失败', error);
    }
    rawCache.set(char, names);
    return names.slice();
}

export const v3 = {
    getStrokeNames(char) {
        if (typeof char !== 'string' || Array.from(char).length !== 1) return [];
        if (cache.has(char)) return cache.get(char).slice();
        const raw = rawStrokeNames(char);
        let names = raw.map((name, index) => corrections[char]?.[index] ?? name);
        // Some traditional glyphs have verified paths but no cnchar name row.
        // Use the reviewed per-character correction table only when it covers the
        // full stroke count; a partial row must not masquerade as complete data.
        const corrected = corrections[char];
        if (!names.length && corrected) {
            const indexes = Object.keys(corrected).map(Number).filter(Number.isInteger);
            const length = indexes.length ? Math.max(...indexes) + 1 : 0;
            if (length && indexes.length === length) {
                names = Array.from({ length }, (_, index) => corrected[index] || null);
            }
        }
        cache.set(char, names);
        return names.slice();
    },

    getStrokeName(points, char, index) {
        if (!Number.isInteger(index) || index < 0) return '暂缺';
        return this.getStrokeNames(char)[index] || '暂缺';
    }
};
