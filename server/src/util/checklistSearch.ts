export const checklistSearchKeywords = (query: string): string[] => {
    const terms = [...query.toLowerCase().matchAll(/"([^"]*)(?:"|$)|[^\s"]+/g)]
        .map(([word, phrase]) => (phrase ?? word).trim())
        .filter(Boolean);
    return [...new Set(terms)].sort();
};

const exactMatch = Symbol('search exact match');

export const exactSearchField = (value: string) => ({ [exactMatch]: value.toLowerCase() });

export const matchesChecklistSearch = (terms: readonly string[], fields: readonly unknown[]) => {
    const searchable = fields.flat(Infinity).filter((field) => field != null);
    return terms.every((term) =>
        searchable.some((field) =>
            typeof field === 'object' && field !== null && exactMatch in field
                ? field[exactMatch] === term
                : String(field).toLowerCase().includes(term),
        ),
    );
};

export const indexSearchFields = (fields: readonly unknown[]) => {
    const text_fields: string[] = [];
    const exact_fields: string[] = [];
    for (const field of fields.flat(Infinity)) {
        if (field == null) continue;
        if (typeof field === 'object' && exactMatch in field) exact_fields.push(String(field[exactMatch]));
        else text_fields.push(String(field).toLowerCase());
    }
    return { text_fields, exact_fields, search_text: [...text_fields, ...exact_fields].join('\u001f') };
};
