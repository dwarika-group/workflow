import {
    apiCall,
    apiInterceptor,
    getCsrfToken,
    busySignal,
    ApiEndpoint,
    hasFieldError,
    isCertificateMismatch,
    reportServerUnavailable,
} from './apiClient';
import { apiUrl } from './apiOrigin';
import type { AuthUser, Permission } from 'providers/AuthProvider/AuthProvider.types';
import { mapPermissions } from 'providers/AuthProvider/AuthProvider.model';
import type { EmployeeActivity } from 'providers/EmployeeProvider/employeePresence';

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
    avatar_url?: string | null;
    activity?: EmployeeActivity;
    note: string;
    is_owner?: boolean;
    locked_at?: string;
}): AuthUser {
    return {
        id: data.id,
        name: data.name ?? '',
        phone: data.phone,
        phone_code: data.phone_code,
        designation: data.designation,
        avatar_url: data.avatar_url ?? undefined,
        activity: data.activity,
        note: data.note,
        is_owner: data.is_owner ?? false,
        ...(data.locked_at ? { locked_at: data.locked_at } : {}),
    };
}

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
                certificate: import.meta.env.VITE_APP_KEY,
                'X-Client-Time': String(Date.now()),
                'X-CSRF-Token': getCsrfToken(),
            },
        });
        if (reportServerUnavailable(res.status)) return { success: false, networkError: true };
        const json = await res.json().catch(() => null);
        if (!json) return { success: false, networkError: true };
        if (isCertificateMismatch(res.status, json.message)) {
            apiInterceptor.reportAvailability('app_updating');
            return { success: false, networkError: true };
        }
        apiInterceptor.reportClockSkew(json.data?.clock_skew ? (json.message ?? '') : null);
        if (json.data?.clock_skew) return { success: false, networkError: true };
        if (!res.ok || !json.success || !json.data?.employee) return { success: false };
        apiInterceptor.reportAvailability(null);
        return {
            success: true,
            session: {
                employee: mapUser(json.data.employee),
                permissions: mapPermissions(json.data.permissions ?? []),
            },
        };
    } catch {
        apiInterceptor.reportAvailability('internet_down');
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
        const res = await apiCall<{
            employee: {
                id: string;
                name: string;
                phone: string;
                phone_code?: string;
                designation: string;
                avatar_url?: string;
                activity?: EmployeeActivity;
                note: string;
                is_owner: boolean;
                locked_at?: string;
            };
            permissions: Array<{ module: string; status: 'READ' | 'WRITE' }>;
        }>(ApiEndpoint.auth.verifyOtp, {
            body: payload,
            includeAuth: false,
        });

        if (!res.success || !res.data) {
            const errorData = res.data as { expired?: boolean } | undefined;
            return { success: false, message: res.message ?? '', expired: errorData?.expired };
        }

        return {
            success: true,
            message: res.message ?? '',
            session: {
                employee: mapUser(res.data.employee),
                permissions: mapPermissions(res.data.permissions),
            },
        };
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
