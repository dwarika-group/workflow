import { memo, useState, useEffect } from 'react';
import { Box, CircularProgress, Typography } from '@mui/material';
import { useTheme } from '@mui/material/styles';
import { ContentCard } from 'components';
import type { AttendanceSummaryCardProps } from './AttendanceSummaryCard.types';

const BULLET = '●';

function AttendanceGauge({ attended, total }: { attended: number; total: number }) {
    const theme = useTheme();
    const ratio = total > 0 ? Math.min(1, attended / total) : 0;
    const color = ratio >= 1 ? theme.palette.success.main : theme.palette.error.main;
    const [fillRatio, setFillRatio] = useState(0);

    useEffect(() => {
        // eslint-disable-next-line react-hooks/set-state-in-effect
        setFillRatio(0);
        const t = setTimeout(() => setFillRatio(ratio), 30);
        return () => clearTimeout(t);
    }, [ratio]);

    return (
        <Box sx={{ position: 'relative', display: 'inline-flex' }}>
            <CircularProgress
                variant="determinate"
                value={100}
                size={80}
                thickness={2}
                sx={{ color: 'divider', position: 'absolute', left: 0, top: 0 }}
            />
            <CircularProgress
                variant="determinate"
                value={fillRatio * 100}
                size={80}
                thickness={2}
                sx={{
                    color,
                    '& .MuiCircularProgress-circle': {
                        transition: theme.transitions.create('stroke-dashoffset', {
                            duration: 900,
                            easing: theme.transitions.easing.easeInOut,
                        }),
                    },
                }}
            />
            <Box
                sx={{ position: 'absolute', inset: 0, display: 'flex', alignItems: 'center', justifyContent: 'center' }}
            >
                <Typography sx={{ fontWeight: 700, fontSize: '0.85rem', fontVariantNumeric: 'tabular-nums', color }}>
                    {attended}/{total}
                </Typography>
            </Box>
        </Box>
    );
}

export const AttendanceSummaryCard = memo(function AttendanceSummaryCard({
    summary,
    index,
}: AttendanceSummaryCardProps) {
    const rows = [
        { label: 'Full Closures', value: summary.fullClosedCount, color: 'success.main' },
        { label: 'Full Leaves', value: summary.fullLeaveCount, color: 'error.main' },
        { label: 'Half Closures', value: summary.halfClosedCount, color: 'info.main' },
        { label: 'Half Leaves', value: summary.halfLeaveCount, color: 'warning.main' },
        ...(summary.onDutyCount > 0 ? [{ label: 'On Duty', value: summary.onDutyCount, color: 'text.disabled' }] : []),
    ];

    return (
        <ContentCard
            width="auto"
            index={index}
            sx={{ minHeight: 220, display: 'flex', flexDirection: 'column', width: '100%', maxWidth: '100%' }}
            contentSx={{
                display: 'flex',
                flexDirection: 'column',
                flex: 1,
                gap: { xs: 1.5, sm: 1 },
                '&:last-child': { pb: 2 },
            }}
        >
            <Typography
                variant="overline"
                sx={{
                    fontWeight: 700,
                    letterSpacing: 2,
                    color: 'text.secondary',
                    fontSize: '0.7rem',
                }}
            >
                Overview
            </Typography>
            <Box sx={{ display: 'flex', flex: 1, alignItems: 'center', gap: 3 }}>
                <Box
                    sx={{
                        flex: 1,
                        display: 'flex',
                        alignItems: 'center',
                        justifyContent: 'center',
                    }}
                >
                    <Box
                        component="ul"
                        sx={{
                            minWidth: 0,
                            m: 0,
                            p: 0,
                            listStyle: 'none',
                            display: 'flex',
                            flexDirection: 'column',
                            gap: 1,
                        }}
                    >
                        {rows.map((row) => (
                            <Box
                                component="li"
                                key={row.label}
                                sx={{ display: 'flex', alignItems: 'center', gap: 1, minWidth: 0 }}
                            >
                                <Typography
                                    variant="caption"
                                    component="span"
                                    aria-hidden
                                    sx={{ color: row.color, lineHeight: 1, flexShrink: 0 }}
                                >
                                    {BULLET}
                                </Typography>
                                <Typography variant="body2" color="text.secondary" noWrap sx={{ flex: 1 }}>
                                    {row.label}
                                </Typography>
                                <Typography
                                    variant="body1"
                                    sx={{
                                        whiteSpace: 'nowrap',
                                        ml: 0.5,
                                        '@media (min-width: 400px)': { ml: 3 },
                                    }}
                                >
                                    {row.value}
                                </Typography>
                            </Box>
                        ))}
                    </Box>
                </Box>
                <Box
                    sx={{
                        flex: 1,
                        display: 'flex',
                        alignItems: 'center',
                        justifyContent: 'center',
                    }}
                >
                    <AttendanceGauge attended={summary.attended} total={summary.officeDays} />
                </Box>
            </Box>
        </ContentCard>
    );
});
