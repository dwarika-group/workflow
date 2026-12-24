export const SHEET_ROWS_MAX = 500;
export const SHEET_COLS_MAX = 50;

export interface SheetRange {
    s: { r: number; c: number };
    e: { r: number; c: number };
}

export interface SheetCell {
    key: string;
    text: string;
    rowSpan?: number;
    colSpan?: number;
}

export interface SheetGrid {
    firstRow: number;
    columns: number[];
    rows: SheetCell[][];
    truncated: boolean;
}

export const buildSheetGrid = (values: string[][], range: SheetRange, merges: readonly SheetRange[]): SheetGrid => {
    const lastRow = Math.min(range.e.r, range.s.r + SHEET_ROWS_MAX - 1);
    const lastCol = Math.min(range.e.c, range.s.c + SHEET_COLS_MAX - 1);
    const spans = new Map<string, { rowSpan: number; colSpan: number }>();
    const covered = new Set<string>();
    merges.forEach(({ s, e }) => {
        spans.set(`${s.r}:${s.c}`, {
            rowSpan: Math.min(e.r, lastRow) - s.r + 1,
            colSpan: Math.min(e.c, lastCol) - s.c + 1,
        });
        for (let r = s.r; r <= e.r; r++)
            for (let c = s.c; c <= e.c; c++) if (r !== s.r || c !== s.c) covered.add(`${r}:${c}`);
    });
    const columns = Array.from({ length: lastCol - range.s.c + 1 }, (_, index) => range.s.c + index);
    const rows: SheetCell[][] = [];
    for (let r = range.s.r; r <= lastRow; r++) {
        const row = values[r - range.s.r] ?? [];
        rows.push(
            columns
                .filter((c) => !covered.has(`${r}:${c}`))
                .map((c) => ({ key: `${r}:${c}`, text: String(row[c - range.s.c] ?? ''), ...spans.get(`${r}:${c}`) })),
        );
    }
    return {
        firstRow: range.s.r,
        columns,
        rows,
        truncated: range.e.r > lastRow || range.e.c > lastCol,
    };
};
