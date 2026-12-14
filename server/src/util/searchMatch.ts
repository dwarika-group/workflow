export const searchKeywords = (query: string): string[] => {
    const terms = [...query.toLowerCase().matchAll(/"([^"]*)(?:"|$)|[^\s"]+/g)]
        .map(([word, phrase]) => (phrase ?? word).trim())
        .filter((term) => term && !term.includes('\0'));
    return [...new Set(terms)].sort();
};

const exactMatch = Symbol('search exact match');

export const exactSearchField = (value: string) => ({ [exactMatch]: value.toLowerCase() });

export const matchesSearchFields = (terms: readonly string[], fields: readonly unknown[]) => {
    if (!terms.length) return false;
    const { text_fields, exact_fields } = normalizeSearchFields(fields);
    return terms.some((term) => exact_fields.includes(term) || text_fields.some((field) => field.includes(term)));
};

const normalizeSearchFields = (fields: readonly unknown[]) => {
    const text_fields: string[] = [];
    const exact_fields: string[] = [];
    for (const field of fields.flat(Infinity)) {
        if (field == null) continue;
        if (typeof field === 'object' && exactMatch in field) exact_fields.push(String(field[exactMatch]));
        else text_fields.push(String(field).toLowerCase());
    }
    return { text_fields, exact_fields };
};

export const indexSearchFields = (fields: readonly unknown[]) => {
    const normalized = normalizeSearchFields(fields);
    return { ...normalized, search_text: [...normalized.text_fields, ...normalized.exact_fields].join('\u001f') };
};
