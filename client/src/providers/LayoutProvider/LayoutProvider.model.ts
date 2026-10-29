import LogoutIcon from '@mui/icons-material/LogoutTwoTone';
import NoteIcon from '@mui/icons-material/StickyNote2TwoTone';
import { APP_SPACING } from 'config/theme';
import type { OptionMenuItem } from 'components';
import type { SearchFilters } from './LayoutProvider.types';

export const APPBAR_HEIGHT = 64;
export const APPBAR_HEIGHT_MOBILE = 56;
export const MIN_BUSY_MS = 3000;

export const BOTTOM_NAV_HEIGHT = 56;
export const BOTTOM_NAV_PADDING_MOBILE = 16;
export const MOBILE_TOAST_HEIGHT = 64;
export const FAB_GAP = APP_SPACING.sm * 8;
export const FAB_GAP_MOBILE = APP_SPACING.xs * 8;
export const DESKTOP_TOAST_HEIGHT = MOBILE_TOAST_HEIGHT - FAB_GAP_MOBILE + FAB_GAP;
export const FAB_HEIGHT_PX = 56;

const APPBAR_TITLE_MAX_CHARS = 14;
const APPBAR_SUBTITLE_MAX_CHARS = 18;

const shortenText = (text: string, maxChars: number): string =>
    text.length > maxChars ? `${text.slice(0, maxChars).trimEnd()}…` : text;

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

export const AVATAR_MENU: OptionMenuItem[] = [{ id: 'logout', label: 'Logout', icon: LogoutIcon }];

export const NOTE_MENU_ITEM: OptionMenuItem = { id: 'note', label: 'Note', icon: NoteIcon };

export const DEFAULT_FILTERS: SearchFilters = { order: 'NEWEST', year: new Date().getFullYear() };
