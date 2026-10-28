export const YEAR_PICKER_START_YEAR = 2026;

export function getYearOptions(startYear: number, currentYear: number): { label: string; value: number }[] {
    const length = Math.max(1, currentYear - startYear + 1);
    return Array.from({ length }, (_, i) => ({ value: startYear + i, label: String(startYear + i) }));
}
