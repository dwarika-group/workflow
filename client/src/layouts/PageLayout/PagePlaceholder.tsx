import type { ReactNode } from 'react';
import { Box, Typography } from '@mui/material';

const imageContainerSx = {
    width: 300,
    height: 'clamp(60px, 22vh, 150px)',
    overflow: 'hidden',
    display: 'flex',
    alignItems: 'center',
    justifyContent: 'center',
    flexShrink: 0,
    '& img, & svg': {
        width: 'auto',
        height: 'auto',
        maxWidth: '100%',
        maxHeight: '100%',
        display: 'block',
    },
    '& img': { objectFit: 'contain' },
} as const;

interface PagePlaceholderProps {
    vector?: ReactNode;
    title: ReactNode;
    description: ReactNode;
}

export function PagePlaceholder({ vector, title, description }: PagePlaceholderProps) {
    return (
        <Box
            sx={{
                flex: 1,
                display: 'flex',
                flexDirection: 'column',
                justifyContent: 'center',
                alignItems: 'center',
                p: 4,
                gap: 3,
            }}
        >
            {vector && <Box sx={imageContainerSx}>{vector}</Box>}
            <Box sx={{ display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 1 }}>
                <Typography variant="h6">{title}</Typography>
                <Typography variant="body2" sx={{ opacity: 0.75 }}>
                    {description}
                </Typography>
            </Box>
        </Box>
    );
}
