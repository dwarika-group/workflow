import type { IconButtonProps } from '@mui/material';
import type { SxProps, Theme } from '@mui/material/styles';
import type { CSSProperties } from 'react';

export interface TooltipButtonProps extends IconButtonProps {
    label: string;
    extraSx?: SxProps<Theme>;
    wrapperStyle?: CSSProperties;
}
