import { apiCall, ApiEndpoint } from './apiClient';
import type { ApiResponse } from './apiClient';

export interface PinMetadata {
    locked_at?: string;
}

export interface PinRemoval {
    updated_at: string;
}

export type PinOtpAction = 'SETUP' | 'CHANGE' | 'RESET' | 'REMOVE';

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

function pinChangeBody(pin: string, confirmPin: string, verification: string) {
    if (!/^\d{4}$/.test(pin) || !/^\d{4}$/.test(confirmPin)) throw new Error('PIN must be 4 digits.');
    return { pin: { entry_1: Number(pin), entry_2: Number(confirmPin) }, verification };
}

// PINs and OTP proofs must never enter the offline operation queue.
export const PinService = {
    setup: async (pin: string, confirmPin: string, verification: string) =>
        metadataResult(
            apiCall<PinMetadata>(ApiEndpoint.auth.pinSetup, { body: pinChangeBody(pin, confirmPin, verification) }),
        ),
    verify: async (pin: string) =>
        (await metadataResult(apiCall<PinMetadata>(ApiEndpoint.auth.pinVerify, { body: { pin } }))).metadata,
    requestOtp: async (action: PinOtpAction) =>
        result(await apiCall<{ expires_at: number }>(ApiEndpoint.auth.pinRequestOtp, { body: { action } })),
    verifyOtp: async (action: PinOtpAction, otp: string) =>
        result(
            await apiCall<{ verification: string; expires_at: number }>(ApiEndpoint.auth.pinVerifyOtp, {
                body: { action, otp },
            }),
        ),
    save: async (action: 'CHANGE' | 'RESET', pin: string, confirmPin: string, verification: string) =>
        metadataResult(
            apiCall<PinMetadata>(action === 'CHANGE' ? ApiEndpoint.auth.pinChange : ApiEndpoint.auth.pinReset, {
                body: pinChangeBody(pin, confirmPin, verification),
            }),
        ),
    ping: () => apiCall(ApiEndpoint.auth.pinPing),
    async remove(verification: string) {
        const response = await apiCall(ApiEndpoint.auth.pinRemove, { body: { verification } });
        if (!response.success) throw pinRequestError(response);
        return response.message;
    },
};
