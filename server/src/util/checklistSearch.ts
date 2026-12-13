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
