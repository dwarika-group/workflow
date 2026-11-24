import { Box, Typography } from '@mui/material';
import { alpha } from '@mui/material/styles';
import { APP_SPACING } from 'config/theme';
import { getEntranceAnimationSx } from '../../ContentCard';
import { useContentDialogPreview, useContentDialogType } from './ContentDialog.viewmodel';
import type { ContentDialogRowListProps } from './ContentDialogRows.types';

export function ContentDialogRowList<T>({
    rows,
    renderRow,
    getRowKey,
    scrollRef,
    innerRef,
    boxed = true,
    maxHeight = 235,
    snapRows = false,
    sx,
    loading = false,
    loadingText = 'Loading...',
    emptyText,
}: ContentDialogRowListProps<T>) {
    const isPreview = useContentDialogPreview();
    const dialogType = useContentDialogType();
    const animateRows = dialogType === 'create';

    const snapEnabled = !loading && snapRows && rows.length > 1;

    const rowKey = (row: T, index: number) => (getRowKey ? getRowKey(row, index) : index);
    const isEmpty = rows.length === 0 && !!emptyText;
    const content = loading ? (
        <Typography role="status" sx={{ color: 'text.secondary', textAlign: 'center' }}>
            {loadingText}
        </Typography>
    ) : isEmpty ? (
        <Typography sx={{ color: 'text.disabled', textAlign: 'center' }}>{emptyText}</Typography>
    ) : (
        rows.map((row, index) => (
            <Box
                key={rowKey(row, index)}
                sx={{
                    ...(animateRows && getEntranceAnimationSx(index)),
                    ...(snapEnabled && { scrollSnapAlign: 'start' }),
                }}
            >
                {renderRow(row, index, isPreview)}
            </Box>
        ))
    );

    if (!boxed) {
        return (
            <Box ref={innerRef} sx={{ display: 'flex', flexDirection: 'column', gap: APP_SPACING, ...sx }}>
                {content}
            </Box>
        );
    }

    return (
        <Box
            ref={scrollRef}
            sx={{
                maxHeight,
                overflowY: 'auto',
                display: 'flex',
                flexDirection: 'column',
                gap: APP_SPACING,
                p: loading || isEmpty ? 2 : APP_SPACING,
                border: 1,
                borderColor: (theme) => alpha(theme.palette.text.primary, 0.23),
                borderRadius: 1,
                ...(snapEnabled && {
                    scrollSnapType: 'y proximity',
                    scrollPaddingTop: (theme) => theme.spacing(1.5),
                    scrollPaddingBottom: (theme) => theme.spacing(1.5),
                }),
                ...sx,
            }}
        >
            <Box ref={innerRef} sx={{ display: 'flex', flexDirection: 'column', gap: APP_SPACING }}>
                {content}
            </Box>
        </Box>
    );
}
