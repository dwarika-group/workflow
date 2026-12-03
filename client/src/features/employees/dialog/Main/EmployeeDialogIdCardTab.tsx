import { Box, CircularProgress, Typography } from '@mui/material';
import type { useEmployeeIdCard } from './useEmployeeIdCard';

export function EmployeeDialogIdCardTab({ card }: { card: ReturnType<typeof useEmployeeIdCard> }) {
    return (
        <Box sx={{ flex: 1, minHeight: 0, overflowY: 'auto', display: 'flex', flexDirection: 'column' }}>
            <Box sx={{ my: 'auto', flexShrink: 0, display: 'grid', justifyItems: 'center' }}>
                {card ? (
                    <Box
                        component="img"
                        src={card.image}
                        alt={card.alt}
                        sx={{ display: 'block', maxWidth: '100%', height: 'auto' }}
                    />
                ) : card === null ? (
                    <Typography color="error" role="alert">
                        Could not load the ID card.
                    </Typography>
                ) : (
                    <CircularProgress size={24} aria-label="Loading ID card" />
                )}
            </Box>
        </Box>
    );
}
