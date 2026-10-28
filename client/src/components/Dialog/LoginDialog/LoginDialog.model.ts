import { APP_SPACING } from 'config/theme';
import type { LoginDialogMode } from './LoginDialog.types';

export const LoginMode = {
    PHONE_INPUT: 'phone_input',
    PHONE_UNKNOWN: 'phone_unknown',
    OTP_INPUT: 'otp_input',
    OTP_INVALID: 'otp_invalid',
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

export const EMPTY_OTP: string[] = Array(OTP_LENGTH).fill('');
export const NO_ERRORS: boolean[] = Array(OTP_LENGTH).fill(false);
export const ALL_ERRORS: boolean[] = Array(OTP_LENGTH).fill(true);

export const isPhoneMode = (m: LoginDialogMode) => m === LoginMode.PHONE_INPUT || m === LoginMode.PHONE_UNKNOWN;
export const isOtpMode = (m: LoginDialogMode) => m === LoginMode.OTP_INPUT || m === LoginMode.OTP_INVALID;
