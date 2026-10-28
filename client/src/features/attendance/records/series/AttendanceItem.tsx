import { memo } from 'react';
import { Box, Typography, Tooltip } from '@mui/material';
import { useTheme } from '@mui/material/styles';
import ArrowDownwardIcon from '@mui/icons-material/ArrowDownwardTwoTone';
import ArrowUpwardIcon from '@mui/icons-material/ArrowUpwardTwoTone';
import dayjs from 'utils/dayjs';
import { ContentCard } from 'components';
import type { AttendanceItemProps } from './AttendanceItem.types';
import { PUNCH_COLS, PUNCH_LABELS, labelSx, getSpecialColor, getSpecialTooltip } from './AttendanceItem.model';
import { APP_SPACING } from 'config/theme';

function PunchTimeline({ punches }: { punches: { status: 'IN' | 'OUT'; time: string }[] }) {
    const theme = useTheme();
    const inColor = theme.palette.secondary.main;
    const outColor = theme.palette.primary.main;
    const emptyColor = theme.palette.action.disabled;

    return (
        <Box sx={{ display: 'flex', flexDirection: 'column', width: '100%', gap: 1 }}>
            <Box sx={{ display: 'flex' }}>
                {Array.from({ length: PUNCH_COLS }, (_, i) => (
                    <Box key={i} sx={{ flex: 1, display: 'flex', justifyContent: 'center' }}>
                        <Typography sx={{ ...labelSx, color: punches[i] ? labelSx.color : 'text.disabled' }}>
                            {PUNCH_LABELS[i]}
                        </Typography>
                    </Box>
                ))}
            </Box>

            <Box sx={{ display: 'flex', position: 'relative' }}>
                <Box
                    sx={{
                        position: 'absolute',
                        zIndex: 0,
                        top: '50%',
                        transform: 'translateY(-50%)',
                        left: 'calc(12.5% + 11px)',
                        right: 'calc(12.5% + 11px)',
                        height: 2,
                        bgcolor: 'divider',
                    }}
                />
                {Array.from({ length: PUNCH_COLS }, (_, i) => {
                    const punch = punches[i];
                    const slotColor = PUNCH_LABELS[i] === 'IN' ? inColor : outColor;
                    const color = punch ? slotColor : emptyColor;
                    return (
                        <Box key={i} sx={{ flex: 1, display: 'flex', justifyContent: 'center', zIndex: 1 }}>
                            <Box
                                sx={{
                                    border: `2px solid ${color}`,
                                    borderRadius: '50%',
                                    p: '3px',
                                    display: 'flex',
                                    alignItems: 'center',
                                    justifyContent: 'center',
                                    bgcolor: 'background.paper',
                                    flexShrink: 0,
                                }}
                            >
                                {PUNCH_LABELS[i] === 'IN' ? (
                                    <ArrowDownwardIcon sx={{ fontSize: 12, color }} />
                                ) : (
                                    <ArrowUpwardIcon sx={{ fontSize: 12, color }} />
                                )}
                            </Box>
                        </Box>
                    );
                })}
            </Box>

            <Box sx={{ display: 'flex' }}>
                {Array.from({ length: PUNCH_COLS }, (_, i) => {
                    const punch = punches[i];
                    return (
                        <Box key={i} sx={{ flex: 1, display: 'flex', justifyContent: 'center' }}>
                            <Typography
                                sx={{
                                    ...labelSx,
                                    fontVariantNumeric: 'tabular-nums',
                                    color: punch ? labelSx.color : 'text.disabled',
                                }}
                            >
                                {punch?.time ?? '—'}
                            </Typography>
                        </Box>
                    );
                })}
            </Box>
        </Box>
    );
}

export default memo(function AttendanceItem({ row, index }: AttendanceItemProps) {
    const d = dayjs(row.date);
    const { special } = row;
    const colorKey = special ? getSpecialColor(special) : null;
    const dateSx = colorKey ? { color: `${colorKey}.main` } : undefined;

    const tooltip = special ? getSpecialTooltip(special) : null;

    const dateBlock = (
        <Box sx={{ width: 44, textAlign: 'center', flexShrink: 0 }}>
            <Typography sx={{ ...labelSx, ...dateSx }}>{d.format('ddd')}</Typography>
            <Typography sx={{ fontSize: '1.25rem', fontWeight: 700, lineHeight: 1.2, ...dateSx }}>
                {d.format('DD')}
            </Typography>
            <Typography sx={{ ...labelSx, ...dateSx }}>{d.format('MMM')}</Typography>
        </Box>
    );

    return (
        <ContentCard index={index}>
            <Box sx={{ display: 'flex', alignItems: 'center', gap: APP_SPACING }}>
                {tooltip ? <Tooltip title={tooltip}>{dateBlock}</Tooltip> : dateBlock}
                <Box sx={{ flex: 1, minWidth: 0 }}>
                    <PunchTimeline punches={row.punches} />
                </Box>
            </Box>
        </ContentCard>
    );
});
