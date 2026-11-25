import { apiCall, ApiEndpoint } from './apiClient';
import type { ApiResponse } from './apiClient';

export interface PinMetadata {
    pin_enabled: boolean;
    pin_updated_at: string | null;
}

export type PinOtpAction = 'setup' | 'change' | 'reset' | 'remove';

async function result<T>(request: Promise<ApiResponse<T>>): Promise<T> {
    const response = await request;
    if (!response.success || !response.data) {
        const data = response.data as { expired?: boolean } | undefined;
        throw Object.assign(new Error(response.message || 'Please try again.'), { expired: data?.expired === true });
    }
    return response.data;
}

async function metadataResult<T extends PinMetadata>(request: Promise<ApiResponse<T>>): Promise<T> {
    const data = await result(request);
    if (
        typeof data.pin_enabled !== 'boolean' ||
        (data.pin_updated_at === null
            ? data.pin_enabled
            : typeof data.pin_updated_at !== 'string' || !Number.isFinite(Date.parse(data.pin_updated_at)))
    )
        throw new Error('Could not check account locking.');
    return data;
}

// PINs and OTP proofs must never enter the offline operation queue.
export const PinService = {
    setup: (pin: string, confirmPin: string, proof: string) =>
        metadataResult(
            apiCall<PinMetadata>(ApiEndpoint.auth.pinSetup, { body: { pin, confirm_pin: confirmPin, proof } }),
        ),
    verify: (pin: string) =>
        metadataResult(apiCall<PinMetadata & { verified_at: string }>(ApiEndpoint.auth.pinVerify, { body: { pin } })),
    requestOtp: (action: PinOtpAction) =>
        result(apiCall<{ expires_at: number }>(ApiEndpoint.auth.pinRequestOtp, { body: { action } })),
    verifyOtp: (action: PinOtpAction, otp: string) =>
        result(
            apiCall<{ proof: string; expires_at: number }>(ApiEndpoint.auth.pinVerifyOtp, { body: { action, otp } }),
        ),
    save: (action: 'change' | 'reset', pin: string, confirmPin: string, proof: string) =>
        metadataResult(
            apiCall<PinMetadata>(action === 'change' ? ApiEndpoint.auth.pinChange : ApiEndpoint.auth.pinReset, {
                body: { pin, confirm_pin: confirmPin, proof },
            }),
        ),
    remove: (proof: string) => metadataResult(apiCall<PinMetadata>(ApiEndpoint.auth.pinRemove, { body: { proof } })),
};
