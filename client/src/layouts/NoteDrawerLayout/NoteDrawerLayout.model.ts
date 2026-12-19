import {
    NAVIGATION_SAFE_AREA_INSET,
    APPBAR_HEIGHT,
    APPBAR_HEIGHT_MOBILE,
} from 'providers/LayoutProvider/LayoutProvider.model';

export const DRAWER_WIDTH = 300;

export const paperSx = {
    width: DRAWER_WIDTH,
    boxSizing: 'border-box' as const,
    top: {
        xs: `calc(${APPBAR_HEIGHT_MOBILE}px + env(safe-area-inset-top, 0px))`,
        sm: `calc(${APPBAR_HEIGHT}px + env(safe-area-inset-top, 0px))`,
    },
    bottom: NAVIGATION_SAFE_AREA_INSET,
    height: 'auto',
    overflow: 'hidden',
};
