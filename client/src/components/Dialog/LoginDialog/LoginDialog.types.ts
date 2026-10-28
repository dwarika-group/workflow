import type { LoginMode } from './LoginDialog.model';

export type LoginDialogMode = (typeof LoginMode)[keyof typeof LoginMode];

export interface LoginDialogProps {
    isOpen: boolean;
    mode: LoginDialogMode;
    phone?: string;
    otpExpiresAt?: number;
    textData: { serverMessage: string };
    onLogin: (phone: string) => Promise<boolean>;
    onVerify: (otp: string) => Promise<boolean>;
    onBack?: () => void;
    onExpire?: () => void;
    errorKey?: number;
}
