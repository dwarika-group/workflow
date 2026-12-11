import type { Permission } from 'util/types.util';

export type { RequestOtpBody, VerifyOtpBody } from './otp.validation';

export interface RequestOtpResult {
    expiresAt: number;
}

export interface VerifyOtpResult {
    auth: { access_token: string; refresh_token: string };
    data: {
        employee_id: string;
        permissions: Permission[];
    };
}
