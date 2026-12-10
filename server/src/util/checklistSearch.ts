export const checklistSearchKeywords = (query: string): string[] => {
    const terms = [...query.toLowerCase().matchAll(/"([^"]*)(?:"|$)|[^\s"]+/g)]
        .map(([word, phrase]) => (phrase ?? word).trim())
        .filter(Boolean);
    return [...new Set(terms)].sort();
};

export const matchesChecklistSearch = (terms: readonly string[], fields: readonly unknown[]) => {
    const searchFields = fields.flat().flatMap((field) => (field == null ? [] : [String(field).toLowerCase()]));
    return terms.every((term) => searchFields.some((field) => field.includes(term)));
};
