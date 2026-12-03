import { Box, CircularProgress, Typography } from '@mui/material';
import { ID_CARD } from './EmployeeDialog.model';
import type { useEmployeeIdCard } from './useEmployeeIdCard';

export function EmployeeDialogIdCardTab({ card }: { card: ReturnType<typeof useEmployeeIdCard> }) {
    return (
        <Box
            aria-busy={card === undefined}
            sx={{
                display: 'grid',
                placeItems: 'center',
                mx: 'auto',
                width: '100%',
                maxWidth: ID_CARD.BG_W,
                aspectRatio: `${ID_CARD.BG_W} / ${ID_CARD.BG_H}`,
            }}
        >
            {card ? (
                <Box
                    component="img"
                    src={card.image}
                    alt={card.alt}
                    width={ID_CARD.BG_W}
                    height={ID_CARD.BG_H}
                    draggable={false}
                    onDragStart={(event) => event.preventDefault()}
                    onContextMenu={(event) => event.preventDefault()}
                    sx={{
                        display: 'block',
                        width: '100%',
                        height: 'auto',
                        userSelect: 'none',
                        WebkitUserSelect: 'none',
                        WebkitUserDrag: 'none',
                        WebkitTouchCallout: 'none',
                    }}
                />
            ) : card === null ? (
                <Typography color="error" role="alert">
                    Could not load the ID card.
                </Typography>
            ) : (
                <CircularProgress size={24} aria-label="Loading ID card" />
            )}
        </Box>
    );
}
