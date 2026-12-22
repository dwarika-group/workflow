import { getOverlayAlpha } from '@mui/material/styles';
import type { Theme } from '@mui/material/styles';
import { blend } from '@mui/system';
import { APP_SPACING, SPACING_UNIT_PX } from 'config/theme';
import { shortenText } from 'utils/name';
import type { SearchFilters } from './LayoutProvider.types';
import { busySignal } from 'services/apiClient';

export const APPBAR_HEIGHT = 64;
export const APPBAR_HEIGHT_MOBILE = 56;
export const APP_BAR_ELEVATION = 2;

export const appBarBackground = ({ palette }: Theme): string =>
    palette.mode === 'dark'
        ? blend(palette.background.paper, '#fff', getOverlayAlpha(APP_BAR_ELEVATION))
        : palette.primary.main;

export const MIN_BUSY_MS = 3000;

export function startFakeAppBarBusy(ms = 1000) {
    const release = busySignal.push();
    setTimeout(release, ms);
}

export const BOTTOM_NAV_HEIGHT = 56;
export const BOTTOM_NAV_BORDER_WIDTH = 1;
export const NAVIGATION_SAFE_AREA_INSET = 'var(--navigation-safe-area-inset, 0px)';
export const BOTTOM_NAV_INSET = `max(var(--bottom-nav-touch-padding, 0px), ${NAVIGATION_SAFE_AREA_INSET})`;
export const BOTTOM_NAV_OFFSET = `${BOTTOM_NAV_HEIGHT + BOTTOM_NAV_BORDER_WIDTH}px + ${BOTTOM_NAV_INSET}`;
export const APP_SPACING_PX = APP_SPACING.sm * SPACING_UNIT_PX;
export const FAB_GAP = APP_SPACING_PX;
export const FAB_GAP_MOBILE = APP_SPACING.xs * SPACING_UNIT_PX;
export const FAB_HEIGHT_PX = 56;
const TOAST_CARD_HEIGHT = 52;
export const MOBILE_TOAST_HEIGHT = TOAST_CARD_HEIGHT + FAB_GAP_MOBILE;
export const DESKTOP_TOAST_HEIGHT = TOAST_CARD_HEIGHT + FAB_GAP;

export const fabGapFor = (isMobile: boolean): number => (isMobile ? FAB_GAP_MOBILE : FAB_GAP);
export const toastRowHeightFor = (isMobile: boolean): number => (isMobile ? MOBILE_TOAST_HEIGHT : DESKTOP_TOAST_HEIGHT);

export const DRAWER_WIDTH = 300;
export const DESKTOP_DRAWER_WIDTH = DRAWER_WIDTH + APP_SPACING_PX;

export const drawerPaperSx = {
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

const APPBAR_TITLE_MAX_CHARS = 15;
const APPBAR_SUBTITLE_MAX_CHARS = 18;

export const shortenAppBarTitle = (text = ''): string => shortenText(text, APPBAR_TITLE_MAX_CHARS);

export const shortenAppBarSubtitle = (text = ''): string => shortenText(text, APPBAR_SUBTITLE_MAX_CHARS);

export const avatarSx = {
    width: 36,
    height: 36,
    bgcolor: 'primary.main',
    color: 'primary.contrastText',
    fontWeight: 700,
    fontSize: '0.875rem',
} as const;

export const DEFAULT_FILTERS: SearchFilters = { order: 'NEWEST' };
