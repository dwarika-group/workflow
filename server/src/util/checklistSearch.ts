export const checklistSearchKeywords = (query: string): string[] => {
    const terms = [...query.toLowerCase().matchAll(/"([^"]*)(?:"|$)|[^\s"]+/g)]
        .map(([word, phrase]) => (phrase ?? word).trim())
        .filter(Boolean);
    return [...new Set(terms)].sort();
};

export const matchesChecklistSearch = (terms: readonly string[], fields: readonly (string | null | undefined)[]) =>
    terms.every((term) => fields.some((field) => field?.toLowerCase().includes(term)));
