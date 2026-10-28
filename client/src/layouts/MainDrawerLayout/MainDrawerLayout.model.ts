import { APPBAR_HEIGHT, APPBAR_HEIGHT_MOBILE } from 'providers/LayoutProvider/LayoutProvider.model';

export const DRAWER_WIDTH = 300;

export const paperSx = {
    width: DRAWER_WIDTH,
    boxSizing: 'border-box' as const,
    top: { xs: `${APPBAR_HEIGHT_MOBILE}px`, sm: `${APPBAR_HEIGHT}px` },
    height: { xs: `calc(100% - ${APPBAR_HEIGHT_MOBILE}px)`, sm: `calc(100% - ${APPBAR_HEIGHT}px)` },
    overflow: 'hidden',
};
