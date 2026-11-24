import { keyframes } from '@mui/system';
import { APP_SPACING } from 'config/theme';
import type { SigninDialogMode } from './SigninDialog.types';

export const SigninMode = {
    OTP_GENERATE: 'otp_generate',
    OTP_VERIFY: 'otp_verify',
    PIN_VERIFY: 'pin_verify',
    PIN_GENERATE: 'pin_generate',
    RATE_LIMIT: 'rate_limit',
    TIME_DILATION: 'time_dilation',
} as const;

const THEME_SPACING_UNIT = 8;
export const APP_SPACING_PX = APP_SPACING.xs * THEME_SPACING_UNIT;

export const OTP_LENGTH = 4;
export const OTP_BOX_SIZE = 56;
export const PHONE_MIN_LENGTH = 4;
export const PHONE_MAX_LENGTH = 15;
export const FOCUS_DELAY_MS = 100;
export const CONTENT_WIDTH = OTP_LENGTH * OTP_BOX_SIZE + (OTP_LENGTH - 1) * APP_SPACING_PX;
export const DIALOG_WIDTH = 440;

export const BACKDROP_SLIDE_MS = 3000;
export const BACKDROP_FADE_MS = 1000;

const photoNumber = (path: string): number => Number(/(\d+)\.jpg$/.exec(path)?.[1] ?? 0);

export const orderBackdropPhotos = (photos: Record<string, string>): string[] =>
    Object.entries(photos)
        .sort(([a], [b]) => photoNumber(a) - photoNumber(b))
        .map(([, url]) => url);

export const BACKDROP_PHOTOS = orderBackdropPhotos(
    import.meta.glob('./backdrop/*.jpg', { query: '?url', import: 'default', eager: true }) as Record<string, string>,
);

const BACKDROP_CYCLE_MS = BACKDROP_PHOTOS.length * BACKDROP_SLIDE_MS;
const cyclePoint = (ms: number) => `${((ms / BACKDROP_CYCLE_MS) * 100).toFixed(3)}%`;

const backdropFade =
    BACKDROP_PHOTOS.length > 1
        ? keyframes`
              0% { opacity: 0; }
              ${cyclePoint(BACKDROP_FADE_MS)} { opacity: 1; }
              ${cyclePoint(BACKDROP_SLIDE_MS)} { opacity: 1; }
              ${cyclePoint(BACKDROP_SLIDE_MS + BACKDROP_FADE_MS)} { opacity: 0; }
              100% { opacity: 0; }
          `
        : null;

export const backdropAnimation = (index: number): string =>
    backdropFade
        ? `${backdropFade} ${BACKDROP_CYCLE_MS}ms ease-in-out ${index * BACKDROP_SLIDE_MS - BACKDROP_FADE_MS}ms infinite both`
        : 'none';

export const EMPTY_OTP: string[] = Array(OTP_LENGTH).fill('');
export const NO_ERRORS: boolean[] = Array(OTP_LENGTH).fill(false);
export const ALL_ERRORS: boolean[] = Array(OTP_LENGTH).fill(true);

export const isPhoneMode = (mode: SigninDialogMode) => mode === SigninMode.OTP_GENERATE;
export const isOtpMode = (mode: SigninDialogMode) => mode === SigninMode.OTP_VERIFY;
