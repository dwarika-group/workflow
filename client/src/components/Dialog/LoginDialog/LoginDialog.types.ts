import type { LoginMode } from './LoginDialog.model';

export type LoginDialogMode = (typeof LoginMode)[keyof typeof LoginMode];

export interface LoginDialogProps {
    isOpen: boolean;
    mode: LoginDialogMode;
    phone?: string;
    phoneCode?: string;
    otpExpiresAt?: number;
    textData: { serverMessage: string; phoneRejected?: boolean; error?: boolean };
    showBranding?: boolean;
    pending?: boolean;
    onForgot?: () => void;
    onLogout?: () => void;
    logoutDisabled?: boolean;
    releasedAt?: Date | null;
    onLogin?: (phone: string) => Promise<boolean>;
    onVerify?: (otp: string) => Promise<boolean>;
    onBack?: () => void;
    onExpire?: () => void;
    errorKey?: number;
}
