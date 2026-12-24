import { Box } from '@mui/material';
import { APP_SPACING } from 'config/theme';
import { FIELD_PREFIX_WIDTH } from './FieldRow.model';
import type { FieldRowProps } from './FieldRow.types';

export function FieldRow({ children, columns = 2, prefix = false, sx }: FieldRowProps) {
    return (
        <Box
            sx={[
                {
                    display: 'grid',
                    gridTemplateColumns: {
                        xs: 'minmax(0, 1fr)',
                        sm: prefix ? `${FIELD_PREFIX_WIDTH}px minmax(0, 1fr)` : `repeat(${columns}, minmax(0, 1fr))`,
                    },
                    alignItems: 'start',
                    gap: APP_SPACING,
                },
                ...(Array.isArray(sx) ? sx : sx ? [sx] : []),
            ]}
        >
            {children}
        </Box>
    );
}
