import type { SessionEmployee } from 'modules/employees/employees.service';

export type { RequestOtpBody, VerifyOtpBody } from './otp.validation';

export interface RequestOtpResult {
    expiresAt: number;
}

export interface VerifyOtpResult {
    auth: { access_token: string; refresh_token: string };
    data: {
        employee: SessionEmployee;
    };
}
