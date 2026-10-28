import { useTheme } from '@mui/material/styles';
import useMediaQuery from '@mui/material/useMediaQuery';
import type { Breakpoint } from '@mui/material/styles';

export const DESKTOP_BREAKPOINT: Breakpoint = 'md';
export const COMPACT_BREAKPOINT: Breakpoint = 'sm';

export const TOUCH_DEVICE_MEDIA_QUERY = '@media (hover: none)';

export function useIsDesktop(): boolean {
    const theme = useTheme();
    return useMediaQuery(theme.breakpoints.up(DESKTOP_BREAKPOINT));
}

export function useIsCompactScreen(): boolean {
    const theme = useTheme();
    return !useMediaQuery(theme.breakpoints.up(COMPACT_BREAKPOINT));
}
