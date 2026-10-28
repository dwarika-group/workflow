import { forwardRef } from 'react';
import { IconButton, Tooltip } from '@mui/material';
import type { TooltipButtonProps } from './TooltipButton.types';

export const TooltipButton = forwardRef<HTMLButtonElement, TooltipButtonProps>(
    ({ label, title: _t, sx, extraSx, wrapperStyle, ...props }, ref) => (
        <Tooltip title={label} enterDelay={500}>
            <span style={{ display: 'inline-flex', alignItems: 'center', ...wrapperStyle }}>
                <IconButton
                    ref={ref}
                    sx={[
                        ...(Array.isArray(sx) ? sx : sx ? [sx] : []),
                        ...(Array.isArray(extraSx) ? extraSx : extraSx ? [extraSx] : []),
                    ]}
                    {...props}
                />
            </span>
        </Tooltip>
    ),
);
