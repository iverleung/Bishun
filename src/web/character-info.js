import cnchar from 'cnchar';
import fallbackReadings from './character-readings-fallback.json' with { type: 'json' };

const isSingleHan = value => typeof value === 'string' && Array.from(value).length === 1 && /^\p{Script=Han}$/u.test(value);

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
    // cnchar does not cover some traditional glyphs. Use the recorder's canonical
    // word list only when it maps the character to exactly one reading; ambiguous
    // characters stay unresolved rather than picking a contextual pronunciation.
    if (dictionary === cnchar && Object.hasOwn(fallbackReadings.entries, character)) {
        const source = fallbackReadings.entrySources?.[character] ?? fallbackReadings.source;
        return [{ value: fallbackReadings.entries[character], source }];
    }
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
