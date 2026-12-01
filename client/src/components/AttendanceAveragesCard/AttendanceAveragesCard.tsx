import { memo } from 'react';
import type { ReactNode } from 'react';
import { Box, Typography } from '@mui/material';
import { useTheme } from '@mui/material/styles';
import ArrowDownwardIcon from '@mui/icons-material/ArrowDownwardTwoTone';
import ArrowUpwardIcon from '@mui/icons-material/ArrowUpwardTwoTone';
import DesignServicesIcon from '@mui/icons-material/DesignServicesTwoTone';
import RestaurantIcon from '@mui/icons-material/RestaurantTwoTone';
import { ContentCard } from 'components';

interface PairItem {
    label: string;
    value: string;
    color: string;
    icon: ReactNode;
}

export interface AttendanceAveragesCardProps {
    title: string;
    summary: { avgCheckInTime: string; avgCheckOutTime: string; avgOfficeDuration: number; avgOooDuration: number };
    index?: number;
    fill?: boolean;
}

function formatDur(totalMin: number): string {
    const h = Math.floor(totalMin / 60);
    const m = Math.round(totalMin % 60);
    if (h === 0) return `${m}m`;
    if (m === 0) return `${h}h`;
    return `${h}h ${m}m`;
}

function TimelineDotNode({ item }: { item: PairItem }) {
    return (
        <Box
            sx={{
                border: `2px solid ${item.color}`,
                borderRadius: '50%',
                p: '3px',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
                bgcolor: 'background.paper',
                flexShrink: 0,
            }}
        >
            {item.icon}
        </Box>
    );
}

function TimelinePair({ left, right }: { left: PairItem; right: PairItem }) {
    return (
        <Box sx={{ width: '100%', display: 'flex', flexDirection: 'column', gap: 1.5 }}>
            <Box sx={{ display: 'flex' }}>
                <Box sx={{ flex: 1, display: 'flex', justifyContent: 'center' }}>
                    <Typography variant="body2" color="text.secondary" sx={{ whiteSpace: 'nowrap' }}>
                        {left.label}
                    </Typography>
                </Box>
                <Box sx={{ flex: 1, display: 'flex', justifyContent: 'center' }}>
                    <Typography variant="body2" color="text.secondary" sx={{ whiteSpace: 'nowrap' }}>
                        {right.label}
                    </Typography>
                </Box>
            </Box>

            <Box sx={{ display: 'flex', position: 'relative' }}>
                <Box
                    sx={{
                        position: 'absolute',
                        zIndex: 0,
                        top: '50%',
                        transform: 'translateY(-50%)',
                        left: 'calc(25% + 11px)',
                        right: 'calc(25% + 11px)',
                        height: 2,
                        bgcolor: 'divider',
                    }}
                />
                <Box sx={{ flex: 1, display: 'flex', justifyContent: 'center', zIndex: 1 }}>
                    <TimelineDotNode item={left} />
                </Box>
                <Box sx={{ flex: 1, display: 'flex', justifyContent: 'center', zIndex: 1 }}>
                    <TimelineDotNode item={right} />
                </Box>
            </Box>

            <Box sx={{ display: 'flex' }}>
                <Box sx={{ flex: 1, display: 'flex', justifyContent: 'center' }}>
                    <Typography variant="body1" sx={{ whiteSpace: 'nowrap' }}>
                        {left.value}
                    </Typography>
                </Box>
                <Box sx={{ flex: 1, display: 'flex', justifyContent: 'center' }}>
                    <Typography variant="body1" sx={{ whiteSpace: 'nowrap' }}>
                        {right.value}
                    </Typography>
                </Box>
            </Box>
        </Box>
    );
}

export const AttendanceAveragesCard = memo(function AttendanceAveragesCard({
    title,
    summary,
    index,
    fill = false,
}: AttendanceAveragesCardProps) {
    const theme = useTheme();
    const successColor = theme.palette.success.main;
    const infoColor = theme.palette.info.main;

    const leftPair: [PairItem, PairItem] = [
        {
            label: 'Arrival Hours',
            value: summary.avgCheckInTime,
            color: successColor,
            icon: <ArrowDownwardIcon sx={{ fontSize: 12, color: successColor }} />,
        },
        {
            label: 'Checkout Hours',
            value: summary.avgCheckOutTime,
            color: infoColor,
            icon: <ArrowUpwardIcon sx={{ fontSize: 12, color: infoColor }} />,
        },
    ];

    const rightPair: [PairItem, PairItem] = [
        {
            label: 'Work Hours',
            value: formatDur(summary.avgOfficeDuration),
            color: successColor,
            icon: <DesignServicesIcon sx={{ fontSize: 12, color: successColor }} />,
        },
        {
            label: 'Break Hours',
            value: formatDur(summary.avgOooDuration),
            color: infoColor,
            icon: <RestaurantIcon sx={{ fontSize: 12, color: infoColor }} />,
        },
    ];

    return (
        <ContentCard
            width="auto"
            height="auto"
            index={index}
            sx={
                fill
                    ? { display: 'flex', flexDirection: 'column', width: '100%', maxWidth: '100%' }
                    : { width: '100%', maxWidth: '100%' }
            }
            contentSx={{
                display: 'flex',
                flexDirection: 'column',
                ...(fill ? { flex: 1 } : {}),
                gap: { xs: 1.5, sm: 1 },
                '&:last-child': { pb: 2 },
            }}
        >
            <Typography
                variant="overline"
                sx={{
                    fontWeight: 700,
                    letterSpacing: 2,
                    textAlign: 'center',
                    color: 'text.secondary',
                    fontSize: '0.7rem',
                }}
            >
                {title}
            </Typography>
            <Box
                sx={{
                    display: 'grid',
                    gridTemplateColumns: 'repeat(auto-fit, minmax(min(240px, 100%), 1fr))',
                    py: 2,
                    columnGap: 2,
                    rowGap: 4,
                    ...(fill ? { my: 'auto' } : {}),
                }}
            >
                <TimelinePair left={leftPair[0]} right={leftPair[1]} />
                <TimelinePair left={rightPair[0]} right={rightPair[1]} />
            </Box>
        </ContentCard>
    );
});
