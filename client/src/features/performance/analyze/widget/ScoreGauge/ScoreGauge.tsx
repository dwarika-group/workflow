import { memo } from 'react';
import { Typography } from '@mui/material';
import { useTheme } from '@mui/material/styles';
import EmojiEventsIcon from '@mui/icons-material/EmojiEventsTwoTone';
import { GaugeRing } from 'components';

export const ScoreGauge = memo(function ScoreGauge({ value }: { value: number }) {
    const theme = useTheme();
    const pct = Math.round(value);
    const perfect = value === 0;
    const color = perfect ? theme.palette.success.main : theme.palette.error.main;

    return (
        <GaugeRing ratio={(value + 100) / 100} color={color}>
            {perfect ? (
                <EmojiEventsIcon sx={{ fontSize: 28, color }} />
            ) : (
                <Typography sx={{ fontWeight: 700, fontSize: '0.9rem', color }}>{pct}%</Typography>
            )}
        </GaugeRing>
    );
});
