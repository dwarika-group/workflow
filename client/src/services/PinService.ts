import { apiCall, ApiEndpoint } from './apiClient';
import type { ApiResponse } from './apiClient';

export interface PinMetadata {
    locked_at?: string;
}

export interface PinRemoval {
    updated_at: string;
}

export type PinPurpose = 'SETUP' | 'CHANGE' | 'FORGOT' | 'REMOVE';

const otpAction = (purpose: PinPurpose) => (purpose === 'REMOVE' ? 'REMOVE' : 'RESET');

function pinRequestError(response: ApiResponse): Error {
    const data = response.data as { expired?: boolean } | undefined;
    return Object.assign(new Error(response.message || 'Please try again.'), { expired: data?.expired === true });
}

function result<T>(response: ApiResponse<T>): T {
    if (!response.success || !response.data) throw pinRequestError(response);
    return response.data;
}

async function metadataResult(request: Promise<ApiResponse<PinMetadata>>) {
    const response = await request;
    const metadata = result(response);
    if (typeof metadata.locked_at !== 'string' || !Number.isFinite(Date.parse(metadata.locked_at)))
        throw new Error('Could not check account locking.');
    return { metadata, message: response.message };
}

function pinResetBody(pin: string, confirmPin: string, verification: string) {
    if (!/^\d{4}$/.test(pin) || !/^\d{4}$/.test(confirmPin)) throw new Error('PIN must be 4 digits.');
    return { pin: { entry_1: Number(pin), entry_2: Number(confirmPin) }, verification };
}

// PINs and OTP proofs must never enter the offline operation queue.
export const PinService = {
    verify: async (pin: string) =>
        (await metadataResult(apiCall<PinMetadata>(ApiEndpoint.auth.pinVerify, { body: { pin } }))).metadata,
    requestOtp: async (purpose: PinPurpose) =>
        result(
            await apiCall<{ expires_at: number }>(ApiEndpoint.auth.pinRequestOtp, {
                body: { action: otpAction(purpose) },
            }),
        ),
    verifyOtp: async (purpose: PinPurpose, otp: string) =>
        result(
            await apiCall<{ verification: string; expires_at: number }>(ApiEndpoint.auth.pinVerifyOtp, {
                body: { action: otpAction(purpose), otp },
            }),
        ),
    reset: async (pin: string, confirmPin: string, verification: string) =>
        metadataResult(
            apiCall<PinMetadata>(ApiEndpoint.auth.pinReset, { body: pinResetBody(pin, confirmPin, verification) }),
        ),
    async remove(verification: string) {
        const response = await apiCall(ApiEndpoint.auth.pinRemove, { body: { verification } });
        if (!response.success) throw pinRequestError(response);
        return response.message;
    },
};
