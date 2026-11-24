import { memo } from 'react';
import { Box, Typography } from '@mui/material';
import { useTheme } from '@mui/material/styles';
import ClearIcon from '@mui/icons-material/ClearTwoTone';
import DoneIcon from '@mui/icons-material/DoneTwoTone';
import Timeline from '@mui/lab/Timeline';
import TimelineItem from '@mui/lab/TimelineItem';
import TimelineSeparator from '@mui/lab/TimelineSeparator';
import TimelineConnector from '@mui/lab/TimelineConnector';
import TimelineContent from '@mui/lab/TimelineContent';
import TimelineOppositeContent from '@mui/lab/TimelineOppositeContent';
import { ScoreGauge } from 'features/performance/analyze/widget/ScoreGauge';
import { GaugeCard } from 'components';
import type { MetricCardProps } from './MetricCard.types';

export const MetricCard = memo(function MetricCard(props: MetricCardProps) {
    const { title, completed, delayed, pending, score, index } = props;
    const { palette } = useTheme();
    const totalColor = palette.secondary.main;
    const completedColor = palette.success.main;
    const delayedColor = palette.warning.main;
    const pendingColor = palette.error.main;

    const rows = [
        {
            label: title,
            value: props.title === 'Received' ? props.received : props.delegated,
            color: totalColor,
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
                        color: totalColor,
                    }}
                >
                    ?
                </Box>
            ),
        },
        {
            label: 'Completed',
            value: completed,
            color: completedColor,
            icon: <DoneIcon sx={{ fontSize: 12, color: completedColor }} />,
        },
        {
            label: 'Delayed',
            value: delayed,
            color: delayedColor,
            icon: <DoneIcon sx={{ fontSize: 12, color: delayedColor }} />,
        },
        {
            label: 'Pending',
            value: pending,
            color: pendingColor,
            icon: <ClearIcon sx={{ fontSize: 12, color: pendingColor }} />,
        },
    ];

    return (
        <GaugeCard title={title} index={index} gauge={<ScoreGauge value={score} />}>
            <Box sx={{ display: 'table' }}>
                <Timeline position="right" sx={{ p: 0, m: 0 }}>
                    {rows.map((row, i) => (
                        <TimelineItem key={row.label} sx={{ minHeight: 48, '&:before': { display: 'none' } }}>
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
        </GaugeCard>
    );
});
