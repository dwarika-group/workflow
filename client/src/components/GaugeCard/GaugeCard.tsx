import { useEffect, useState } from 'react';
import type { ReactNode } from 'react';
import { Box, CircularProgress, Typography } from '@mui/material';
import { useTheme } from '@mui/material/styles';
import { ContentCard } from 'components';

export interface GaugeRingProps {
    ratio: number;
    color: string;
    children: ReactNode;
}

export interface GaugeCardProps {
    title: ReactNode;
    index?: number;
    gauge: ReactNode;
    children: ReactNode;
}

export function GaugeRing({ ratio, color, children }: GaugeRingProps) {
    const theme = useTheme();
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
                {children}
            </Box>
        </Box>
    );
}

export function GaugeCard({ title, index, gauge, children }: GaugeCardProps) {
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
                    textAlign: 'center',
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
                    {children}
                </Box>
                <Box
                    sx={{
                        flex: 1,
                        display: 'flex',
                        alignItems: 'center',
                        justifyContent: 'center',
                    }}
                >
                    {gauge}
                </Box>
            </Box>
        </ContentCard>
    );
}
