import type { SigninMode } from './SigninDialog.model';

export type SigninDialogMode = (typeof SigninMode)[keyof typeof SigninMode];

export interface SigninDialogProps {
    isOpen: boolean;
    mode: SigninDialogMode;
    phone?: string;
    phoneCode?: string;
    otpExpiresAt?: number;
    textData: { serverMessage: string; phoneRejected?: boolean; error?: boolean };
    showBranding?: boolean;
    solidBackdrop?: boolean;
    pending?: boolean;
    onForgot?: () => void;
    onSignout?: () => void;
    signoutDisabled?: boolean;
    releasedAt?: Date | null;
    onSignin?: (phone: string) => Promise<boolean>;
    onVerify?: (code: string, confirmPin?: string) => Promise<boolean>;
    onBack?: () => void;
    onExpire?: () => void;
    errorKey?: number;
}
