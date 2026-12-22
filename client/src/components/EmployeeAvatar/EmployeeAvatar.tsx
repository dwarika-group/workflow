import { memo } from 'react';
import { Avatar, Badge, Tooltip } from '@mui/material';
import type { AvatarProps } from '@mui/material';
import { useEmployeePresenceDetails } from 'providers/EmployeeProvider';
import { PROTECTED_IMAGE_PROPS, PROTECTED_IMAGE_STYLE } from 'utils/protectedImage';

export interface EmployeeAvatarProps extends AvatarProps {
    employeeId: string | undefined;
}

const PRESENCE_COLORS = { online: 'success.main', idle: 'warning.main', offline: 'offline.main' } as const;

export const EmployeeAvatar = memo(function EmployeeAvatar({ employeeId, slotProps, ...props }: EmployeeAvatarProps) {
    const { status: presence, label } = useEmployeePresenceDetails(employeeId);

    return (
        <Tooltip title={label} enterDelay={300}>
            <Badge
                variant="dot"
                overlap="circular"
                anchorOrigin={{ vertical: 'bottom', horizontal: 'right' }}
                data-presence={presence}
                sx={{
                    flexShrink: 0,
                    verticalAlign: 'middle',
                    // Keep the stock badge's z-index inside the avatar, below sticky picker headings.
                    zIndex: 0,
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
                <Avatar
                    {...PROTECTED_IMAGE_PROPS}
                    {...props}
                    slotProps={{
                        ...slotProps,
                        img: { ...PROTECTED_IMAGE_PROPS, style: PROTECTED_IMAGE_STYLE, ...slotProps?.img },
                    }}
                />
            </Badge>
        </Tooltip>
    );
});
