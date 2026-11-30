import cnchar from 'cnchar';
import fallbackReadings from './character-readings-fallback.json' with { type: 'json' };

const isSingleHan = value => typeof value === 'string' && Array.from(value).length === 1 && /^\p{Script=Han}$/u.test(value);
const READING_VALUE = /^[\p{Script=Latin}\p{M}]+$/u;
export const READING_SOURCES = new Set(['cnchar', 'canonical-example', 'moe-2021']);

// A malformed entry invalidates the whole fallback row instead of silently
// publishing a partial or unattributed set of dictionary pronunciations.
export function fallbackReadingCandidates(character, catalog = fallbackReadings) {
    if (!isSingleHan(character) || !Object.hasOwn(catalog.entries, character)) return [];
    const entry = catalog.entries[character];
    const readings = Array.isArray(entry) ? entry : [entry];
    const configuredSources = Object.hasOwn(catalog.entrySources ?? {}, character)
        ? catalog.entrySources[character]
        : catalog.source;
    const sources = Array.isArray(configuredSources)
        ? configuredSources
        : Array(readings.length).fill(configuredSources);
    if (!readings.length || sources.length !== readings.length
        || readings.some(reading => typeof reading !== 'string' || !READING_VALUE.test(reading))
        || sources.some(source => typeof source !== 'string' || !READING_SOURCES.has(source))) return [];

    const seen = new Set();
    const candidates = [];
    for (let index = 0; index < readings.length; index += 1) {
        if (seen.has(readings[index])) continue;
        seen.add(readings[index]);
        candidates.push({ value: readings[index], source: sources[index] });
    }
    return candidates;
}

// Dictionary candidates, not contextual pronunciation or a claim of normative review.
export function characterReadingCandidates(character, dictionary = cnchar) {
    if (!isSingleHan(character)) return [];
    try {
        const result = dictionary.spell(character, 'poly', 'tone', 'low', 'array');
        if (Array.isArray(result) && result.length === 1 && typeof result[0] === 'string') {
            const value = result[0];
            const readings = value.startsWith('(') && value.endsWith(')') ? value.slice(1, -1).split('|') : [value];
            if (readings.length && readings.every(reading => /^[\p{Script=Latin}\p{M}]+$/u.test(reading))) {
                return [...new Set(readings)].map(reading => ({ value: reading, source: 'cnchar' }));
            }
        }
    } catch { /* Fall through to the canonical fallback. */ }
    // cnchar does not cover some traditional glyphs. The checked fallback keeps
    // every listed dictionary candidate and its source, all provisional.
    if (dictionary === cnchar) return fallbackReadingCandidates(character);
    return [];
}

export function characterReadings(character, dictionary = cnchar) {
    return characterReadingCandidates(character, dictionary).map(candidate => candidate.value);
}

let radicalDictionary;

export function characterRadical(character, dictionary) {
    if (!isSingleHan(character)) return null;
    const result = dictionary([character]);
    const value = Array.isArray(result) && result.length === 1 ? result[0]?.radical : null;
    return isSingleHan(value) ? value : null;
}

export async function loadCharacterRadical(character, { timeoutMs = 3000 } = {}) {
    if (!isSingleHan(character)) return null;
    // Load this optional dictionary chunk after a character is available. A late
    // import may still be reused next time, but must not leave the UI waiting.
    radicalDictionary ||= import('cnchar-radical').then(module => module.default);
    let timer;
    try {
        const dictionary = await Promise.race([
            radicalDictionary,
            new Promise((resolve, reject) => { timer = setTimeout(() => reject(new Error('部首数据加载超时')), timeoutMs); })
        ]);
        return characterRadical(character, dictionary);
    } finally { clearTimeout(timer); }
}
