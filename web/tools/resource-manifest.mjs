const VOLATILE_FIELDS = new Set(['gzipBytes']);

export function manifestMismatches(actual, expected) {
    const keys = new Set([...Object.keys(expected), ...Object.keys(actual ?? {})]);
    return [...keys].filter(key => !VOLATILE_FIELDS.has(key)
        && JSON.stringify(actual?.[key]) !== JSON.stringify(expected[key]));
}
