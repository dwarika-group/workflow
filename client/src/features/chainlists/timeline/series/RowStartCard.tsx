import { Fragment, memo } from 'react';
import { Box, CircularProgress, Divider, Typography } from '@mui/material';
import { alpha } from '@mui/material/styles';
import type { Theme } from '@mui/material/styles';
import PreviewIcon from '@mui/icons-material/VisibilityTwoTone';
import RemoveIcon from '@mui/icons-material/DeleteTwoTone';
import { TooltipButton } from 'components';
import { APP_SPACING } from 'config/theme';
import { POINT_CARD_HEIGHT, START_CARD_ACTION_WIDTH, formatTimelineDate } from './ProjectTaskRow.model';
import { useRowStartCardViewModel } from './RowStartCard.viewmodel';
import type { RowStartCardProps } from './RowStartCard.types';

const rotatedSerialSx = {
    transform: 'rotate(-90deg)',
} as const;

const actionIconBoxSx = {
    width: 56,
    height: 56,
    flexShrink: 0,
    display: 'inline-flex',
    alignItems: 'center',
    justifyContent: 'center',
    border: '1px solid',
    borderColor: (theme: Theme) => alpha(theme.palette.text.primary, 0.23),
    borderRadius: 1,
} as const;

export default memo(function RowStartCard({
    row_id: rowId,
    serial_number: serialNumber,
    fields,
    fieldsWidth,
    created_at: createdAt,
    onDeleteFormPhoto,
    onRemoveRow,
    writeDisabled,
}: RowStartCardProps) {
    const { textFields, hasAttachments, previewLoading, openPreview, fieldsScrollRef } = useRowStartCardViewModel({
        rowId,
        fields,
        onDeleteFormPhoto,
        removeDisabled: writeDisabled,
    });

    return (
        <Box
            id={`chainlist-timeline-rowstart-${rowId}`}
            sx={{
                width: '100%',
                height: POINT_CARD_HEIGHT,
                flexShrink: 0,
                overflow: 'hidden',
                display: 'flex',
                alignItems: 'center',
                border: '1px solid',
                borderColor: 'divider',
                borderRadius: 1,
                py: APP_SPACING.xs,
                pl: APP_SPACING.xs / 2,
                pr: APP_SPACING.xs,
                bgcolor: 'searchBar.background',
            }}
        >
            <Box
                sx={{
                    width: START_CARD_ACTION_WIDTH,
                    height: START_CARD_ACTION_WIDTH,
                    flexShrink: 0,
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'center',
                    mr: APP_SPACING.xs / 2,
                }}
            >
                <Typography variant="caption" component="p" sx={{ ...rotatedSerialSx, m: 0 }}>
                    #{serialNumber}
                </Typography>
            </Box>
            <Box
                ref={fieldsScrollRef}
                sx={{
                    width: fieldsWidth,
                    flexShrink: 0,
                    minWidth: 0,
                    overflowX: 'auto',
                    display: 'inline-flex',
                    alignItems: 'center',
                    mr: APP_SPACING.xs,
                }}
            >
                <Box
                    sx={{
                        position: 'relative',
                        flexShrink: 0,
                        minWidth: '100%',
                        display: 'flex',
                        alignItems: 'center',
                    }}
                >
                    <Box sx={{ flexShrink: 0, whiteSpace: 'nowrap' }}>
                        <Typography variant="caption" component="p" sx={{ m: 0, mb: 1 }}>
                            Timestamp
                        </Typography>
                        <Typography variant="caption" component="p" sx={{ m: 0 }}>
                            {formatTimelineDate(createdAt)}
                        </Typography>
                    </Box>
                    {textFields.map((field) => (
                        <Fragment key={field.label}>
                            <Divider orientation="vertical" flexItem sx={{ mx: 1.5 }} />
                            <Box sx={{ flexShrink: 0, whiteSpace: 'nowrap' }}>
                                <Typography variant="caption" component="p" sx={{ m: 0, mb: 1 }}>
                                    {field.label}
                                </Typography>
                                <Typography variant="caption" component="p" sx={{ m: 0 }}>
                                    {field.data || '—'}
                                </Typography>
                            </Box>
                        </Fragment>
                    ))}
                    <Box
                        sx={{
                            position: 'absolute',
                            left: 0,
                            right: 0,
                            top: '50%',
                            height: '1px',
                            bgcolor: 'divider',
                        }}
                    />
                </Box>
            </Box>
            <Box sx={{ display: 'flex', gap: APP_SPACING.xs, flexShrink: 0 }}>
                <Box component="span" sx={actionIconBoxSx}>
                    <TooltipButton
                        label="Preview"
                        aria-label="preview attachments"
                        onClick={openPreview}
                        disabled={!hasAttachments || previewLoading}
                    >
                        {previewLoading ? <CircularProgress size={18} /> : <PreviewIcon />}
                    </TooltipButton>
                </Box>
                {onRemoveRow && (
                    <Box component="span" sx={actionIconBoxSx}>
                        <TooltipButton
                            label="Remove"
                            aria-label="remove row"
                            color="error"
                            disabled={writeDisabled}
                            onClick={() => onRemoveRow(rowId)}
                        >
                            <RemoveIcon />
                        </TooltipButton>
                    </Box>
                )}
            </Box>
        </Box>
    );
});
