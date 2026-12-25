import { memo } from 'react';
import type { ReactNode } from 'react';
import { Badge, Tooltip } from '@mui/material';
import { PRESENCE_COLORS } from 'utils/presence';
import type { PresenceDetails } from 'utils/presence';

export interface PresenceBadgeProps {
    presence: PresenceDetails;
    children: ReactNode;
}

export const PresenceBadge = memo(function PresenceBadge({ presence, children }: PresenceBadgeProps) {
    return (
        <Tooltip title={presence.label} enterDelay={300}>
            <Badge
                variant="dot"
                overlap="circular"
                anchorOrigin={{ vertical: 'bottom', horizontal: 'right' }}
                data-presence={presence.status}
                sx={{
                    flexShrink: 0,
                    verticalAlign: 'middle',
                    zIndex: 0,
                    '& .MuiBadge-badge': {
                        width: 10,
                        height: 10,
                        borderRadius: '50%',
                        bgcolor: PRESENCE_COLORS[presence.status],
                        boxShadow: (theme) => `0 0 0 2px ${theme.palette.background.paper}`,
                        pointerEvents: 'none',
                    },
                }}
            >
                {children}
            </Badge>
        </Tooltip>
    );
});
