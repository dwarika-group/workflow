import type { ReactNode } from 'react';
import type { SxProps, Theme } from '@mui/material';

export interface FieldRowProps {
    children: ReactNode;
    columns?: number;
    prefix?: boolean;
    sx?: SxProps<Theme>;
}
