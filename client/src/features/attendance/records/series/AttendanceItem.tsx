import { memo } from 'react';
import { Badge, Box, Typography, Tooltip } from '@mui/material';
import { useTheme } from '@mui/material/styles';
import ArrowDownwardIcon from '@mui/icons-material/ArrowDownwardTwoTone';
import ArrowUpwardIcon from '@mui/icons-material/ArrowUpwardTwoTone';
import dayjs from 'utils/dayjs';
import { ContentCard } from 'components';
import type { AttendanceItemProps } from './AttendanceItem.types';
import { PUNCH_COLS, PUNCH_LABELS, labelSx, getSpecialColor, getSpecialTooltip } from './AttendanceItem.model';
import { APP_SPACING, statusBadgeSlotProps } from 'config/theme';

function PunchTimeline({ punches }: { punches: { status: 'IN' | 'OUT'; time: string }[] }) {
    const theme = useTheme();
    const inColor = theme.palette.success.main;
    const outColor = theme.palette.info.main;
    const emptyColor = theme.palette.action.disabled;
    const labels = PUNCH_LABELS.slice(0, punches.length > 2 ? PUNCH_COLS : 2);
    const connectorInset = `calc(${50 / labels.length}% + 11px)`;

    return (
        <Box sx={{ display: 'flex', flexDirection: 'column', width: '100%', gap: 1 }}>
            <Box sx={{ display: 'flex' }}>
                {labels.map((label, i) => (
                    <Box key={i} sx={{ flex: 1, display: 'flex', justifyContent: 'center' }}>
                        <Typography sx={{ ...labelSx, color: punches[i] ? labelSx.color : 'text.disabled' }}>
                            {label}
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
                        left: connectorInset,
                        right: connectorInset,
                        height: 2,
                        bgcolor: 'divider',
                    }}
                />
                {labels.map((label, i) => {
                    const punch = punches[i];
                    const slotColor = label === 'IN' ? inColor : outColor;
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
                                {label === 'IN' ? (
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
                {labels.map((_, i) => {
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
    const specialColor = special && getSpecialColor(special);

    const dateBlock = (
        <Box sx={{ width: 44, textAlign: 'center', flexShrink: 0 }}>
            <Typography sx={labelSx}>{d.format('ddd')}</Typography>
            <Typography sx={{ fontSize: '1.25rem', fontWeight: 700, lineHeight: 1.2 }}>{d.format('DD')}</Typography>
            <Typography sx={labelSx}>{d.format('MMM')}</Typography>
        </Box>
    );

    return (
        <ContentCard index={index}>
            <Box sx={{ display: 'flex', alignItems: 'center', gap: APP_SPACING }}>
                {special ? (
                    <Tooltip title={getSpecialTooltip(special)}>
                        <Badge
                            badgeContent="i"
                            color={specialColor === 'text.disabled' ? 'default' : (specialColor ?? 'default')}
                            slotProps={
                                specialColor === 'text.disabled'
                                    ? {
                                          badge: {
                                              ...statusBadgeSlotProps.badge,
                                              sx: { ...statusBadgeSlotProps.badge.sx, bgcolor: specialColor },
                                          },
                                      }
                                    : statusBadgeSlotProps
                            }
                        >
                            {dateBlock}
                        </Badge>
                    </Tooltip>
                ) : (
                    dateBlock
                )}
                <Box sx={{ flex: 1, minWidth: 0 }}>
                    <PunchTimeline punches={row.punches} />
                </Box>
            </Box>
        </ContentCard>
    );
});
