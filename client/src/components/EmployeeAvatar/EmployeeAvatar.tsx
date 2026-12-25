import { memo } from 'react';
import { Avatar } from '@mui/material';
import type { AvatarProps } from '@mui/material';
import { useEmployeePresenceDetails } from 'providers/EmployeeProvider';
import { PresenceBadge } from 'components/PresenceBadge';
import { PROTECTED_IMAGE_PROPS, PROTECTED_IMAGE_STYLE } from 'utils/protectedImage';

export interface EmployeeAvatarProps extends AvatarProps {
    employeeId: string | undefined;
}

export const EmployeeAvatar = memo(function EmployeeAvatar({ employeeId, slotProps, ...props }: EmployeeAvatarProps) {
    const presence = useEmployeePresenceDetails(employeeId);

    return (
        <PresenceBadge presence={presence}>
            <Avatar
                {...PROTECTED_IMAGE_PROPS}
                {...props}
                slotProps={{
                    ...slotProps,
                    img: { ...PROTECTED_IMAGE_PROPS, style: PROTECTED_IMAGE_STYLE, ...slotProps?.img },
                }}
            />
        </PresenceBadge>
    );
});
