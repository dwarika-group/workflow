export function isFieldsValid(values: unknown[]): boolean {
    return values.every((value) => {
        if (typeof value === 'boolean') return value;
        if (value === null || value === undefined) return false;
        if (typeof value === 'string') return value.trim() !== '';
        return true;
    });
}
