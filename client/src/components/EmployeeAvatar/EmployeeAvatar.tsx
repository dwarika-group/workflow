import { memo } from 'react';
import { Avatar, Badge, Tooltip } from '@mui/material';
import type { AvatarProps } from '@mui/material';
import { useEmployeePresence } from 'providers/EmployeeProvider';

export interface EmployeeAvatarProps extends AvatarProps {
    employeeId: string | undefined;
}

const PRESENCE_LABELS = { online: 'Online', idle: 'Idle', offline: 'Offline' } as const;
const PRESENCE_COLORS = { online: 'success.main', idle: 'warning.main', offline: 'offline.main' } as const;

export const EmployeeAvatar = memo(function EmployeeAvatar({ employeeId, ...props }: EmployeeAvatarProps) {
    const presence = useEmployeePresence(employeeId);

    return (
        <Tooltip title={PRESENCE_LABELS[presence]} enterDelay={300}>
            <Badge
                variant="dot"
                overlap="circular"
                anchorOrigin={{ vertical: 'bottom', horizontal: 'right' }}
                data-presence={presence}
                sx={{
                    flexShrink: 0,
                    verticalAlign: 'middle',
                    '& .MuiBadge-badge': {
                        width: 10,
                        height: 10,
                        borderRadius: '50%',
                        bgcolor: PRESENCE_COLORS[presence],
                        boxShadow: (theme) => `0 0 0 2px ${theme.palette.background.paper}`,
                        pointerEvents: 'none',
                    },
                }}
            >
                <Avatar {...props} />
            </Badge>
        </Tooltip>
    );
});
