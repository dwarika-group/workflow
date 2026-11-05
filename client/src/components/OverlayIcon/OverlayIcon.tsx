import type { ReactNode } from 'react';
import { Box } from '@mui/material';
import { alpha } from '@mui/material/styles';
import type { Theme } from '@mui/material/styles';

export function OverlayIcon({ children }: { children: ReactNode }) {
    return (
        <Box
            component="span"
            sx={{
                width: 56,
                height: 56,
                display: 'inline-flex',
                alignItems: 'center',
                justifyContent: 'center',
                border: '1px solid',
                borderColor: (theme: Theme) => alpha(theme.palette.text.primary, 0.23),
                borderRadius: 1,
                bgcolor: 'searchBar.background',
                '&:hover': { borderColor: 'text.primary' },
            }}
        >
            {children}
        </Box>
    );
}
