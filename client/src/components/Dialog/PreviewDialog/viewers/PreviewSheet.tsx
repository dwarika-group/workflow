import { useEffect, useMemo, useRef, useState } from 'react';
import { Box, Typography } from '@mui/material';
import { PREVIEW_SCROLL_SX } from './previewFrame';
import { PreviewError } from './PreviewError';
import { PreviewLoading } from './PreviewLoading';
import { usePreviewBlob } from './usePreviewBlob';
import { buildSheetGrid, SHEET_COLS_MAX, SHEET_ROWS_MAX } from './sheetGrid';
import type { PagedViewerProps } from './pagedViewer.types';

type Xlsx = typeof import('xlsx');
type Workbook = ReturnType<Xlsx['read']>;

const CELL_SX = {
    border: 1,
    borderColor: 'divider',
    px: 1,
    py: 0.5,
    whiteSpace: 'pre-wrap',
    verticalAlign: 'top',
    minWidth: 64,
    maxWidth: 320,
    overflowWrap: 'anywhere',
} as const;

const HEADER_SX = {
    ...CELL_SX,
    position: 'sticky',
    bgcolor: 'background.paper',
    color: 'text.secondary',
    fontWeight: 500,
    textAlign: 'center',
    minWidth: 40,
    zIndex: 1,
} as const;

export function PreviewSheet({ file, page, onPages }: PagedViewerProps) {
    const { blob, error } = usePreviewBlob(file.src);
    const onPagesRef = useRef(onPages);
    onPagesRef.current = onPages;
    const [book, setBook] = useState<{ xlsx: Xlsx; workbook: Workbook } | null>(null);
    const [broken, setBroken] = useState(false);

    useEffect(() => {
        if (!blob) return;
        let cancelled = false;
        Promise.all([import('xlsx'), blob.arrayBuffer()])
            .then(([xlsx, buffer]) => {
                const workbook = xlsx.read(buffer, { type: 'array', dense: false });
                if (cancelled) return;
                setBook({ xlsx, workbook });
                onPagesRef.current(workbook.SheetNames.length, workbook.SheetNames);
            })
            .catch(() => {
                if (!cancelled) setBroken(true);
            });
        return () => {
            cancelled = true;
        };
    }, [blob]);

    const grid = useMemo(() => {
        if (!book) return null;
        const { xlsx, workbook } = book;
        const sheet = workbook.Sheets[workbook.SheetNames[page - 1] ?? workbook.SheetNames[0]!];
        if (!sheet?.['!ref']) return { firstRow: 0, columns: [], rows: [], truncated: false };
        const range = xlsx.utils.decode_range(sheet['!ref']);
        const values = xlsx.utils.sheet_to_json<string[]>(sheet, {
            header: 1,
            raw: false,
            defval: '',
            blankrows: true,
        });
        return buildSheetGrid(values, range, sheet['!merges'] ?? []);
    }, [book, page]);

    if (error || broken) return <PreviewError file={file} />;
    if (!book || !grid) return <PreviewLoading />;
    const { xlsx } = book;

    return (
        <Box sx={{ ...PREVIEW_SCROLL_SX, bgcolor: 'background.default' }}>
            {grid.rows.length === 0 ? (
                <Typography variant="body2" sx={{ p: 2, color: 'text.secondary' }}>
                    This sheet is empty
                </Typography>
            ) : (
                <Box
                    component="table"
                    sx={{ borderCollapse: 'collapse', typography: 'body2', userSelect: 'text', mb: 7 }}
                >
                    <thead>
                        <tr>
                            <Box component="th" sx={{ ...HEADER_SX, top: 0, left: 0, zIndex: 2 }} />
                            {grid.columns.map((column) => (
                                <Box component="th" key={column} sx={{ ...HEADER_SX, top: 0 }}>
                                    {xlsx.utils.encode_col(column)}
                                </Box>
                            ))}
                        </tr>
                    </thead>
                    <tbody>
                        {grid.rows.map((cells, index) => (
                            <tr key={grid.firstRow + index}>
                                <Box component="th" sx={{ ...HEADER_SX, left: 0 }}>
                                    {grid.firstRow + index + 1}
                                </Box>
                                {cells.map((cell) => (
                                    <Box
                                        component="td"
                                        key={cell.key}
                                        rowSpan={cell.rowSpan}
                                        colSpan={cell.colSpan}
                                        sx={CELL_SX}
                                    >
                                        {cell.text}
                                    </Box>
                                ))}
                            </tr>
                        ))}
                    </tbody>
                </Box>
            )}
            {grid.truncated && (
                <Typography variant="caption" component="p" sx={{ m: 0, px: 2, pb: 2, color: 'text.secondary' }}>
                    {`Showing the first ${SHEET_ROWS_MAX} rows and ${SHEET_COLS_MAX} columns. Download the file to see all of it.`}
                </Typography>
            )}
        </Box>
    );
}
