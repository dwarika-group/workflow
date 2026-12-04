import { memo } from 'react';
import { Box, Typography } from '@mui/material';
import { useTheme } from '@mui/material/styles';
import { GaugeCard, GaugeRing } from 'components';
import { ATTENDANCE_STATUS_COLORS } from '../../series/AttendanceItem.model';
import type { AttendanceSummaryCardProps } from './AttendanceSummaryCard.types';

const BULLET = '●';

function AttendanceGauge({ attended, total }: { attended: number; total: number }) {
    const theme = useTheme();
    const ratio = total > 0 ? Math.min(1, attended / total) : 0;
    const color = ratio >= 1 ? theme.palette.success.main : theme.palette.error.main;

    return (
        <GaugeRing ratio={ratio} color={color}>
            <Typography sx={{ fontWeight: 700, fontSize: '0.85rem', fontVariantNumeric: 'tabular-nums', color }}>
                {attended}/{total}
            </Typography>
        </GaugeRing>
    );
}

export const AttendanceSummaryCard = memo(function AttendanceSummaryCard({
    summary,
    index,
}: AttendanceSummaryCardProps) {
    const rows = [
        {
            label: 'Full Closures',
            value: summary.fullClosedCount,
            color: `${ATTENDANCE_STATUS_COLORS.fullClosure}.main`,
        },
        { label: 'Full Leaves', value: summary.fullLeaveCount, color: `${ATTENDANCE_STATUS_COLORS.fullLeave}.main` },
        {
            label: 'Half Closures',
            value: summary.halfClosedCount,
            color: `${ATTENDANCE_STATUS_COLORS.halfClosure}.main`,
        },
        { label: 'Half Leaves', value: summary.halfLeaveCount, color: `${ATTENDANCE_STATUS_COLORS.halfLeave}.main` },
        ...(summary.onDutyCount > 0
            ? [{ label: 'On Duty', value: summary.onDutyCount, color: ATTENDANCE_STATUS_COLORS.onDuty }]
            : []),
    ];

    return (
        <GaugeCard
            title="Overview"
            index={index}
            gauge={<AttendanceGauge attended={summary.attended} total={summary.officeDays} />}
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
        </GaugeCard>
    );
});
