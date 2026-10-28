import { memo } from 'react';
import { Box, Typography } from '@mui/material';
import ClearIcon from '@mui/icons-material/ClearTwoTone';
import DoneIcon from '@mui/icons-material/DoneTwoTone';
import Timeline from '@mui/lab/Timeline';
import TimelineItem from '@mui/lab/TimelineItem';
import TimelineSeparator from '@mui/lab/TimelineSeparator';
import TimelineConnector from '@mui/lab/TimelineConnector';
import TimelineContent from '@mui/lab/TimelineContent';
import TimelineOppositeContent from '@mui/lab/TimelineOppositeContent';
import { ScoreGauge } from 'features/performance/analyze/widget/ScoreGauge';
import { ContentCard } from 'components';
import type { MetricCardProps } from './MetricCard.types';

export const MetricCard = memo(function MetricCard({
    title,
    assigned,
    completed,
    score,
    assignedColor,
    completedColor,
    missedColor,
    index,
}: MetricCardProps) {
    const missed = assigned - completed;

    const rows = [
        {
            label: 'Assigned',
            value: assigned,
            color: assignedColor,
            icon: (
                <Box
                    sx={{
                        width: 12,
                        height: 12,
                        display: 'flex',
                        alignItems: 'center',
                        justifyContent: 'center',
                        fontSize: '0.65rem',
                        lineHeight: 1,
                        fontWeight: 900,
                        color: assignedColor,
                    }}
                >
                    ?
                </Box>
            ),
        },
        {
            label: 'Complete',
            value: completed,
            color: completedColor,
            icon: <DoneIcon sx={{ fontSize: 12, color: completedColor }} />,
        },
        {
            label: 'Incomplete',
            value: missed,
            color: missedColor,
            icon: <ClearIcon sx={{ fontSize: 12, color: missedColor }} />,
        },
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
                {title}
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
                    <Box sx={{ display: 'table' }}>
                        <Timeline position="right" sx={{ p: 0, m: 0 }}>
                            {rows.map((row, i) => (
                                <TimelineItem key={row.label} sx={{ minHeight: 72, '&:before': { display: 'none' } }}>
                                    <TimelineOppositeContent
                                        sx={{
                                            flex: 'none',
                                            py: 0,
                                            pl: 0,
                                            pr: 1.5,
                                            width: 96,
                                            display: 'flex',
                                            alignItems: 'center',
                                            justifyContent: 'flex-end',
                                        }}
                                    >
                                        <Typography variant="body2" color="text.secondary" sx={{ textAlign: 'right' }}>
                                            {row.label}
                                        </Typography>
                                    </TimelineOppositeContent>
                                    <TimelineSeparator>
                                        <TimelineConnector sx={{ bgcolor: i === 0 ? 'transparent' : 'divider' }} />
                                        <Box
                                            sx={{
                                                border: `2px solid ${row.color}`,
                                                borderRadius: '50%',
                                                p: '3px',
                                                bgcolor: 'background.paper',
                                                display: 'flex',
                                                alignItems: 'center',
                                                justifyContent: 'center',
                                            }}
                                        >
                                            {row.icon}
                                        </Box>
                                        <TimelineConnector
                                            sx={{
                                                bgcolor: i === rows.length - 1 ? 'transparent' : 'divider',
                                            }}
                                        />
                                    </TimelineSeparator>
                                    <TimelineContent
                                        sx={{
                                            py: 0,
                                            pl: 1.5,
                                            pr: 0,
                                            display: 'flex',
                                            alignItems: 'center',
                                        }}
                                    >
                                        <Typography variant="body1">{row.value}</Typography>
                                    </TimelineContent>
                                </TimelineItem>
                            ))}
                        </Timeline>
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
                    <ScoreGauge value={score} />
                </Box>
            </Box>
        </ContentCard>
    );
});
