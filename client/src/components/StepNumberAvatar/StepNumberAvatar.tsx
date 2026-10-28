import { memo } from 'react';
import { Avatar } from '@mui/material';

export interface StepNumberAvatarProps {
    number: number;
    color: string | null;
    size?: number;
}

export const StepNumberAvatar = memo(function StepNumberAvatar({ number, color, size = 24 }: StepNumberAvatarProps) {
    return (
        <Avatar
            sx={{
                width: size,
                height: size,
                bgcolor: color ?? 'primary.main',
                color: 'primary.contrastText',
                fontWeight: 700,
                fontSize: '0.75rem',
                flexShrink: 0,
            }}
        >
            {number}
        </Avatar>
    );
});
