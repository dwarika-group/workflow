export function stableStringify(value: unknown): string {
    return JSON.stringify(value, (_key, nested: unknown) => {
        if (!nested || typeof nested !== 'object' || Array.isArray(nested)) return nested;
        return Object.fromEntries(Object.entries(nested).sort(([a], [b]) => (a < b ? -1 : a > b ? 1 : 0)));
    });
}
