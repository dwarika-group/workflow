import { employeeAvatarUrl } from 'utils/attachmentUrl';
import {
    apiCall,
    apiInterceptor,
    getCsrfToken,
    busySignal,
    ApiEndpoint,
    hasFieldError,
    isCertificateMismatch,
    restrictionOf,
    reportRateLimit,
} from './apiClient';
import { apiUrl } from './apiOrigin';
import type { AuthUser, Permission, StorageSummary } from 'providers/AuthProvider/AuthProvider.types';
import { mapPermissions } from 'providers/AuthProvider/AuthProvider.model';
import type { EmployeeActivity } from 'providers/EmployeeProvider/employeePresence';
import { Restriction } from '@shared/restriction';
import { APP_KEY } from 'config/env';

export interface AuthSession {
    employee: AuthUser;
    permissions: Permission[];
}

export type RequestOTPResponse =
    { success: true; message: string; expiresAt: number } | { success: false; message: string; phoneRejected: boolean };

export interface VerifyOTPResponse {
    success: boolean;
    session?: AuthSession;
    message: string;
    expired?: boolean;
}

function mapUser(data: {
    id: string;
    name: string;
    phone: string;
    phone_code?: string;
    designation: string;
    avatar?: string | null;
    activity?: EmployeeActivity;
    note: string;
    is_owner?: boolean;
    locked_at?: string;
    storage?: StorageSummary;
}): AuthUser {
    return {
        id: data.id,
        name: data.name ?? '',
        phone: data.phone,
        phone_code: data.phone_code,
        designation: data.designation,
        avatar_url: employeeAvatarUrl(data.id, data.avatar),
        activity: data.activity,
        note: data.note,
        is_owner: data.is_owner ?? false,
        ...(data.locked_at ? { locked_at: data.locked_at } : {}),
        ...(data.storage ? { storage: data.storage } : {}),
    };
}

type SessionEmployeeData = Parameters<typeof mapUser>[0] & {
    permissions?: Array<{ module: string; status: 'READ' | 'WRITE'; amount?: number }>;
};

const toSession = (employee: SessionEmployeeData): AuthSession => ({
    employee: mapUser(employee),
    permissions: mapPermissions(employee.permissions ?? []),
});

type RefreshResult = { success: false; networkError?: boolean } | { success: true; session: AuthSession };
type RefreshListener = (request: Promise<RefreshResult>) => void;
const refreshListeners = new Set<RefreshListener>();

async function refreshSession(): Promise<RefreshResult> {
    const release = busySignal.push();
    try {
        const res = await fetch(apiUrl('/api/v1/authenticate/token/refresh'), {
            method: 'POST',
            credentials: 'include',
            headers: {
                'Content-Type': 'application/json',
                certificate: APP_KEY,
                'X-Client-Time': String(Date.now()),
                'X-CSRF-Token': getCsrfToken(),
            },
        });
        if (res.status >= 500) {
            apiInterceptor.reportAvailability(Restriction.SERVER_DOWN);
            return { success: false, networkError: true };
        }
        const json = await res.json().catch(() => null);
        if (reportRateLimit(res, json)) return { success: false, networkError: true };
        if (!json) return { success: false, networkError: true };
        if (isCertificateMismatch(res.status, json.data)) {
            apiInterceptor.reportAvailability(Restriction.BUILD_OUTDATED);
            return { success: false, networkError: true };
        }
        const clockSkewed = restrictionOf(json.data) === Restriction.CLOCK_SKEWED;
        apiInterceptor.reportClockSkew(clockSkewed ? (json.message ?? '') : null);
        if (clockSkewed) return { success: false, networkError: true };
        if (res.status === 401 || res.status === 403) return { success: false };
        if (!res.ok || !json.success || !json.data?.employee?.id) return { success: false, networkError: true };
        apiInterceptor.reportAvailability(null);
        return { success: true, session: toSession(json.data.employee) };
    } catch {
        apiInterceptor.reportAvailability(Restriction.INTERNET_DOWN);
        return { success: false, networkError: true };
    } finally {
        release();
    }
}

export const AuthService = {
    async requestOTP(payload: { phone: string }): Promise<RequestOTPResponse> {
        const res = await apiCall<{ expires_at: number }>(ApiEndpoint.auth.requestOtp, {
            body: payload,
            includeAuth: false,
        });
        if (res.success) return { success: true, message: res.message ?? '', expiresAt: res.data!.expires_at };
        return { success: false, message: res.message ?? '', phoneRejected: hasFieldError(res, 'phone') };
    },

    async verifyOTP(payload: { phone: string; otp: string }): Promise<VerifyOTPResponse> {
        const res = await apiCall<{ employee: SessionEmployeeData }>(ApiEndpoint.auth.verifyOtp, {
            body: payload,
            includeAuth: false,
        });

        if (!res.success || !res.data) {
            const errorData = res.data as { expired?: boolean } | undefined;
            return { success: false, message: res.message ?? '', expired: errorData?.expired };
        }

        return { success: true, message: res.message ?? '', session: toSession(res.data.employee) };
    },

    refreshToken(): Promise<RefreshResult> {
        const request = refreshSession();
        for (const listener of refreshListeners) listener(request);
        return request;
    },

    onSessionRefresh(listener: RefreshListener): () => void {
        refreshListeners.add(listener);
        return () => {
            refreshListeners.delete(listener);
        };
    },

    async signout(): Promise<void> {
        try {
            await apiCall(ApiEndpoint.auth.signout, { body: {}, includeAuth: false });
        } catch {}
    },
};
