import { memo, useState, useEffect } from 'react';
import { Box, CircularProgress, Typography } from '@mui/material';
import { useTheme } from '@mui/material/styles';
import EmojiEventsIcon from '@mui/icons-material/EmojiEventsTwoTone';

export const ScoreGauge = memo(function ScoreGauge({ value }: { value: number }) {
    const theme = useTheme();
    const pct = Math.round(value);
    const ratio = (pct + 100) / 100;
    const color = pct === 0 ? theme.palette.success.main : theme.palette.error.main;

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
                sx={{
                    position: 'absolute',
                    inset: 0,
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'center',
                }}
            >
                {pct === 0 ? (
                    <EmojiEventsIcon sx={{ fontSize: 28, color }} />
                ) : (
                    <Typography sx={{ fontWeight: 700, fontSize: '0.9rem', color }}>{pct}%</Typography>
                )}
            </Box>
        </Box>
    );
});
