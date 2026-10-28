import { Typography } from '@mui/material';
import type { SectionLabelProps } from './SectionLabel.types';

export function SectionLabel({ children }: SectionLabelProps) {
    return (
        <Typography
            variant="overline"
            sx={{
                fontWeight: 700,
                letterSpacing: 2,
                color: 'text.secondary',
                fontSize: '0.7rem',
                mb: 1.5,
                display: 'block',
            }}
        >
            {children}
        </Typography>
    );
}
