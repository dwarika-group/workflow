import { Box, CircularProgress, Typography } from '@mui/material';
import type { useEmployeeIdCard } from './useEmployeeIdCard';

export function EmployeeDialogIdCardTab({ card }: { card: ReturnType<typeof useEmployeeIdCard> }) {
    if (card) {
        return (
            <Box
                component="img"
                src={card.image}
                alt={card.alt}
                sx={{ display: 'block', mx: 'auto', maxWidth: '100%', height: 'auto' }}
            />
        );
    }

    return (
        <Box sx={{ display: 'grid', justifyItems: 'center', py: 1.5 }}>
            {card === null ? (
                <Typography color="error" role="alert">
                    Could not load the ID card.
                </Typography>
            ) : (
                <CircularProgress size={24} aria-label="Loading ID card" />
            )}
        </Box>
    );
}
