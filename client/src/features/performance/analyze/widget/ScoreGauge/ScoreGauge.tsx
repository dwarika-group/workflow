import { memo } from 'react';
import { Typography } from '@mui/material';
import { useTheme } from '@mui/material/styles';
import EmojiEventsIcon from '@mui/icons-material/EmojiEventsTwoTone';
import { GaugeRing } from 'components';

export const ScoreGauge = memo(function ScoreGauge({ value }: { value: number }) {
    const theme = useTheme();
    const pct = Math.round(value);
    const color = pct === 0 ? theme.palette.success.main : theme.palette.error.main;

    return (
        <GaugeRing ratio={(pct + 100) / 100} color={color}>
            {pct === 0 ? (
                <EmojiEventsIcon sx={{ fontSize: 28, color }} />
            ) : (
                <Typography sx={{ fontWeight: 700, fontSize: '0.9rem', color }}>{pct}%</Typography>
            )}
        </GaugeRing>
    );
});
