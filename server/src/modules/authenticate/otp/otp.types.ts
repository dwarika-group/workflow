import type { AuthUser, Permission } from 'util/types.util';

export type { RequestOtpBody, VerifyOtpBody } from './otp.validation';

export interface RequestOtpResult {
    expiresAt: number;
}

export interface VerifyOtpResult {
    auth: { access_token: string; refresh_token: string };
    data: {
        employee: Omit<AuthUser, 'deleted_at'>;
        permissions: Permission[];
    };
}
