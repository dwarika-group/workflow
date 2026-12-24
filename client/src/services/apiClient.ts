import { useState, useEffect } from 'react';
import {
    getAllRecords,
    putRecord,
    deleteRecords,
    clearStore,
    replaceQueuedOperation,
    updateQueuedFailure,
} from 'services/indexedDb';
import { newCuid } from 'utils/cuid';
import { hasRecentForegroundIntent } from './foregroundActivity';
import { API_ORIGIN, apiUrl } from 'services/apiOrigin';
import { Restriction } from '@shared/restriction';
import { APP_KEY } from 'config/env';

type BusyListener = () => void;

let busyCount = 0;
const busyListeners = new Set<BusyListener>();

function notifyBusy(): void {
    busyListeners.forEach((l) => l());
}

export const busySignal = {
    push(): () => void {
        busyCount++;
        notifyBusy();
        let released = false;
        return () => {
            if (released) return;
            released = true;
            busyCount--;
            notifyBusy();
        };
    },
    isBusy(): boolean {
        return busyCount > 0;
    },
    subscribe(l: BusyListener): () => void {
        busyListeners.add(l);
        return () => busyListeners.delete(l);
    },
};

export function useIsBusy(): boolean {
    const [busy, setBusy] = useState(() => busySignal.isBusy());
    useEffect(() => busySignal.subscribe(() => setBusy(busySignal.isBusy())), []);
    return busy;
}

type RateLimitListener = (releasedAt: Date, message: string) => void;
type ClockSkewListener = (message: string | null) => void;
export type AvailabilityIssue =
    typeof Restriction.SERVER_DOWN | typeof Restriction.INTERNET_DOWN | typeof Restriction.BUILD_OUTDATED;
type AvailabilityListener = (issue: AvailabilityIssue | null) => void;
type SessionExpiredListener = () => void;
type TokenRefresher = () => Promise<boolean | 'deferred'>;

class ApiInterceptor {
    private rateLimitListeners = new Set<RateLimitListener>();
    private clockSkewListeners = new Set<ClockSkewListener>();
    private availabilityListeners = new Set<AvailabilityListener>();
    private sessionExpiredListeners = new Set<SessionExpiredListener>();
    private tokenRefresher: TokenRefresher | null = null;
    private tokenState: 'ok' | 'refreshing' | 'deferred' | 'expired' = 'refreshing';
    private refreshWaiters: Array<(ok: boolean) => void> = [];
    private executionChain: Promise<unknown> = Promise.resolve();

    executeInOrder<T>(task: () => Promise<T>): Promise<T> {
        const run = this.executionChain.then(task);
        this.executionChain = run.catch(() => {});
        return run;
    }

    triggerRateLimit(releasedAt: Date, message: string): void {
        this.rateLimitListeners.forEach((l) => l(releasedAt, message));
    }

    subscribeRateLimit(listener: RateLimitListener): () => void {
        this.rateLimitListeners.add(listener);
        return () => this.rateLimitListeners.delete(listener);
    }

    reportClockSkew(message: string | null): void {
        this.clockSkewListeners.forEach((l) => l(message));
    }

    subscribeClockSkew(listener: ClockSkewListener): () => void {
        this.clockSkewListeners.add(listener);
        return () => this.clockSkewListeners.delete(listener);
    }

    reportAvailability(issue: AvailabilityIssue | null): void {
        this.availabilityListeners.forEach((listener) => listener(issue));
    }

    subscribeAvailability(listener: AvailabilityListener): () => void {
        this.availabilityListeners.add(listener);
        return () => this.availabilityListeners.delete(listener);
    }

    setTokenRefresher(fn: TokenRefresher): void {
        this.tokenRefresher = fn;
    }

    resetSession(): void {
        this.tokenState = 'ok';
        this.flushWaiters(true);
    }

    forceExpire(): void {
        this.tokenState = 'expired';
        this.flushWaiters(false);
    }

    acquireToken(): Promise<boolean> {
        if (this.tokenState === 'ok') return Promise.resolve(true);
        if (this.tokenState !== 'refreshing') return Promise.resolve(false);
        return new Promise((resolve) => this.refreshWaiters.push(resolve));
    }

    tokenUnavailableMessage(): string {
        return this.tokenState === 'deferred' ? 'Please wait before trying again.' : 'Your session has expired.';
    }

    triggerRefresh(): void {
        if (this.tokenState !== 'ok') return;
        this.tokenState = 'refreshing';
        void this.doRefresh();
    }

    private async doRefresh(): Promise<void> {
        if (!this.tokenRefresher) {
            this.tokenState = 'deferred';
            this.flushWaiters(false);
            return;
        }
        const ok = await this.tokenRefresher();
        if (ok === true) {
            this.tokenState = 'ok';
            this.flushWaiters(true);
        } else {
            this.tokenState = ok === 'deferred' ? 'deferred' : 'expired';
            this.flushWaiters(false);
            if (ok !== 'deferred') this.sessionExpiredListeners.forEach((l) => l());
        }
    }

    private flushWaiters(ok: boolean): void {
        const waiters = this.refreshWaiters.splice(0);
        waiters.forEach((resolve) => resolve(ok));
    }

    subscribeSessionExpired(listener: SessionExpiredListener): () => void {
        this.sessionExpiredListeners.add(listener);
        return () => this.sessionExpiredListeners.delete(listener);
    }
}

export const apiInterceptor = new ApiInterceptor();

const BASE = `${API_ORIGIN}/api/v1`;

export const AVAILABILITY_MESSAGES: Record<AvailabilityIssue, string> = {
    [Restriction.SERVER_DOWN]: 'The server is currently unavailable.',
    [Restriction.INTERNET_DOWN]: 'Please check your internet connection.',
    [Restriction.BUILD_OUTDATED]: 'The app is updating and may need a reload.',
};

export function reportServerUnavailable(status: number): boolean {
    if (status !== 502 && status !== 503 && status !== 504) return false;
    apiInterceptor.reportAvailability(Restriction.SERVER_DOWN);
    return true;
}

export function reportRateLimit(response: Response, payload: { message?: string; data?: unknown } | null): boolean {
    if (response.status !== 429) return false;
    const data = payload?.data as { release_at?: number } | undefined;
    const reset = Number(data?.release_at);
    const releaseAt = Number.isFinite(reset) && reset > 0 ? reset * 1000 : Date.now() + 60_000;
    apiInterceptor.triggerRateLimit(new Date(releaseAt), payload?.message ?? 'Please wait before trying again.');
    return true;
}

export function restrictionOf(data: unknown): Restriction | null {
    const value = (data as { restriction?: unknown } | null | undefined)?.restriction;
    return Object.values(Restriction).find((restriction) => restriction === value) ?? null;
}

export function isCertificateMismatch(status: number, data: unknown): boolean {
    return status === 401 && restrictionOf(data) === Restriction.BUILD_OUTDATED;
}

export interface ApiResponse<T = unknown> {
    success: boolean;
    message?: string;
    data?: T;
    auth?: { access_token: string; refresh_token?: string };
    error?: unknown;
    httpStatus?: number;
    queued?: boolean;
}

export class ApiError extends Error {
    constructor(message: string) {
        super(message);
        this.name = 'ApiError';
    }
}

export class ServerValidationError extends ApiError {
    readonly fieldErrors: Record<string, string[]>;
    constructor(message: string, fieldErrors: Record<string, string[]>) {
        super(message);
        this.name = 'ServerValidationError';
        this.fieldErrors = fieldErrors;
    }
}

export function parseFieldErrors(res: { httpStatus?: number; error?: unknown }): Record<string, string[]> | null {
    if (res.httpStatus !== 422) return null;
    const error = res.error;
    if (!error || typeof error !== 'object' || Array.isArray(error)) return null;
    return error as Record<string, string[]>;
}

export function hasFieldError(res: { error?: unknown }, field: string): boolean {
    const error = res.error;
    if (!error || typeof error !== 'object' || Array.isArray(error)) return false;
    return Array.isArray((error as Record<string, unknown>)[field]);
}

export function throwOnFailure(
    res: { success: boolean; message?: string; httpStatus?: number; error?: unknown },
    fallbackMessage: string,
): never {
    const fieldErrors = parseFieldErrors(res);
    if (fieldErrors) throw new ServerValidationError(res.message || fallbackMessage, fieldErrors);
    throw new ApiError(res.message || fallbackMessage);
}

export function writeResult<T>(res: ApiResponse<T>, fallback: string): T | null | undefined {
    if (res.success) return res.data ?? null;
    if (res.queued) return undefined;
    if (res.httpStatus === 404) return null;
    if (res.httpStatus === 409 && res.data !== undefined && res.data !== null) return res.data;
    throwOnFailure(res, fallback);
}

export function failureMessage(error: unknown, fallback: string): string {
    if (error instanceof ApiError || (error instanceof Error && error.constructor === Error)) {
        return error.message || fallback;
    }
    return fallback;
}

function reportApiResult(json: ApiResponse): void {
    if (json.success && json.httpStatus !== undefined && json.httpStatus >= 200 && json.httpStatus < 300) {
        apiInterceptor.reportAvailability(null);
    }
    apiInterceptor.reportClockSkew(restrictionOf(json.data) === Restriction.CLOCK_SKEWED ? (json.message ?? '') : null);
}

export function getCsrfToken(): string {
    return (
        document.cookie
            .split('; ')
            .find((r) => r.startsWith('csrf='))
            ?.split('=')[1] ?? ''
    );
}

async function fetchFile(path: string): Promise<Blob | null> {
    const headers = { certificate: APP_KEY, 'X-Client-Time': String(Date.now()) };
    try {
        if (!(await apiInterceptor.acquireToken())) return null;
        const res = await fetchWithTokenRenewal(
            () =>
                fetch(apiUrl(path), {
                    credentials: 'include',
                    cache: 'no-store',
                    headers: { ...headers, 'X-Activity': 'passive' },
                }),
            true,
        );
        if (!res || reportServerUnavailable(res.status) || !res.ok) return null;
        const file = await res.blob();
        apiInterceptor.reportAvailability(null);
        return file;
    } catch {
        apiInterceptor.reportAvailability(Restriction.INTERNET_DOWN);
        return null;
    }
}

const FETCH_RETRY_DELAYS_MS = [300, 600, 1200, 2400];
const WRITE_TIMEOUT_MS = 30_000;
const UPLOAD_TIMEOUT_MS = 300_000;
const TIMED_OUT_MESSAGE = 'Request timed out.';
export const IDEMPOTENCY_HEADER = 'Idempotency-Key';

const isTimeout = (error: unknown): boolean => error instanceof DOMException && error.name === 'TimeoutError';

const withIdempotencyKey = (headers?: Record<string, string>): Record<string, string> => ({
    [IDEMPOTENCY_HEADER]: newCuid(),
    ...headers,
});

const sleep = (ms: number): Promise<void> => new Promise((resolve) => setTimeout(resolve, ms));

async function withNetworkRetry<T>(fn: () => Promise<T>): Promise<T> {
    for (let attempt = 0; ; attempt++) {
        try {
            return await fn();
        } catch (err) {
            if (isTimeout(err) || globalThis.navigator?.onLine === false || attempt >= FETCH_RETRY_DELAYS_MS.length)
                throw err;
            await sleep(FETCH_RETRY_DELAYS_MS[attempt]!);
        }
    }
}

async function reportCertificateMismatch(res: Response): Promise<boolean> {
    if (res.status !== 401) return false;
    const body = await res
        .clone()
        .json()
        .catch(() => null);
    if (!isCertificateMismatch(res.status, body?.data)) return false;
    apiInterceptor.reportAvailability(Restriction.BUILD_OUTDATED);
    return true;
}

async function fetchWithTokenRenewal(
    makeFetch: () => Promise<Response>,
    includeAuth: boolean,
): Promise<Response | null> {
    const res = await makeFetch();
    if (res.status !== 401 || (await reportCertificateMismatch(res)) || !includeAuth) return res;
    apiInterceptor.triggerRefresh();
    if (!(await apiInterceptor.acquireToken())) return null;
    const retried = await makeFetch();
    await reportCertificateMismatch(retried);
    return retried;
}

function uploadFile<T>(
    path: string,
    formData: FormData,
    method = 'POST',
    includeAuth = true,
    extraHeaders?: Record<string, string>,
): Promise<ApiResponse<T>> {
    const headers = withIdempotencyKey(extraHeaders);
    const send = () => sendUpload<T>(path, formData, method, includeAuth, headers);
    return includeAuth ? apiInterceptor.executeInOrder(send) : send();
}

async function sendUpload<T>(
    path: string,
    formData: FormData,
    method: string,
    includeAuth: boolean,
    extraHeaders?: Record<string, string>,
): Promise<ApiResponse<T>> {
    if (includeAuth && !(await apiInterceptor.acquireToken())) {
        return { success: false, message: apiInterceptor.tokenUnavailableMessage() };
    }

    const release = busySignal.push();

    const makeFetch = (): Promise<Response> => {
        const csrf = getCsrfToken();
        return fetch(`${BASE}${path}`, {
            method,
            credentials: 'include',
            headers: {
                certificate: APP_KEY,
                'X-Client-Time': String(Date.now()),
                ...(csrf ? { 'X-CSRF-Token': csrf } : {}),
                ...extraHeaders,
            },
            body: formData,
            signal: AbortSignal.timeout(UPLOAD_TIMEOUT_MS),
        });
    };

    try {
        const json = await withNetworkRetry(async (): Promise<ApiResponse<T>> => {
            const res = await fetchWithTokenRenewal(makeFetch, includeAuth);
            if (!res) return { success: false, message: apiInterceptor.tokenUnavailableMessage() };
            if (reportServerUnavailable(res.status))
                return {
                    success: false,
                    message: AVAILABILITY_MESSAGES[Restriction.SERVER_DOWN],
                    httpStatus: res.status,
                };
            const body = (await res.json().catch(() => null)) as ApiResponse<T> | null;
            return { ...(body ?? { success: false }), httpStatus: res.status };
        });
        reportApiResult(json);
        return json;
    } catch (error) {
        if (isTimeout(error)) return { success: false, message: TIMED_OUT_MESSAGE };
        apiInterceptor.reportAvailability(Restriction.INTERNET_DOWN);
        return { success: false, message: AVAILABILITY_MESSAGES[Restriction.INTERNET_DOWN] };
    } finally {
        release();
    }
}

function request<T>(
    path: string,
    method: string,
    body?: unknown,
    includeAuth = true,
    extraHeaders?: Record<string, string>,
): Promise<ApiResponse<T>> {
    const isWrite = method !== 'GET' && method !== 'HEAD';
    const headers = isWrite ? withIdempotencyKey(extraHeaders) : extraHeaders;
    const send = () => sendRequest<T>(path, method, body, includeAuth, headers);
    return isWrite && includeAuth ? apiInterceptor.executeInOrder(send) : send();
}

async function sendRequest<T>(
    path: string,
    method: string,
    body: unknown,
    includeAuth: boolean,
    extraHeaders?: Record<string, string>,
): Promise<ApiResponse<T>> {
    const passive = (method === 'GET' || method === 'HEAD') && !hasRecentForegroundIntent();
    if (includeAuth && !(await apiInterceptor.acquireToken())) {
        return { success: false, message: apiInterceptor.tokenUnavailableMessage() };
    }

    const release = busySignal.push();

    const makeFetch = (): Promise<Response> => {
        const headers: Record<string, string> = {
            'Content-Type': 'application/json',
            certificate: APP_KEY,
            'X-Client-Time': String(Date.now()),
            ...(passive && { 'X-Activity': 'passive' }),
            ...extraHeaders,
        };
        if (method !== 'GET' && method !== 'HEAD') {
            const csrf = getCsrfToken();
            if (csrf) headers['X-CSRF-Token'] = csrf;
        }
        return fetch(`${BASE}${path}`, {
            method,
            credentials: 'include',
            headers,
            ...(body !== undefined ? { body: JSON.stringify(body) } : {}),
            ...(method !== 'GET' && method !== 'HEAD' && { signal: AbortSignal.timeout(WRITE_TIMEOUT_MS) }),
        });
    };

    try {
        const json = await withNetworkRetry(async (): Promise<ApiResponse<T>> => {
            const res = await fetchWithTokenRenewal(makeFetch, includeAuth);
            if (!res) return { success: false, message: apiInterceptor.tokenUnavailableMessage() };
            if (reportServerUnavailable(res.status))
                return {
                    success: false,
                    message: AVAILABILITY_MESSAGES[Restriction.SERVER_DOWN],
                    httpStatus: res.status,
                };
            const parsed = (await res.json().catch(() => null)) as ApiResponse<T> | null;
            if (!parsed) return { success: res.status === 204, httpStatus: res.status };
            reportRateLimit(res, parsed);
            return { ...parsed, httpStatus: res.status };
        });
        reportApiResult(json);
        return json;
    } catch (error) {
        if (isTimeout(error)) return { success: false, message: TIMED_OUT_MESSAGE };
        apiInterceptor.reportAvailability(Restriction.INTERNET_DOWN);
        return { success: false, message: AVAILABILITY_MESSAGES[Restriction.INTERNET_DOWN] };
    } finally {
        release();
    }
}

export const api = {
    get: <T>(path: string, includeAuth = true, headers?: Record<string, string>) =>
        request<T>(path, 'GET', undefined, includeAuth, headers),
    post: <T>(path: string, body: unknown, includeAuth = true, headers?: Record<string, string>) =>
        request<T>(path, 'POST', body, includeAuth, headers),
    put: <T>(path: string, body: unknown, includeAuth = true) => request<T>(path, 'PUT', body, includeAuth),
    patch: <T>(path: string, body: unknown, includeAuth = true) => request<T>(path, 'PATCH', body, includeAuth),
    delete: <T>(path: string, includeAuth = true) => request<T>(path, 'DELETE', undefined, includeAuth),
    upload: <T>(
        path: string,
        formData: FormData,
        method = 'POST',
        includeAuth = true,
        headers?: Record<string, string>,
    ) => uploadFile<T>(path, formData, method, includeAuth, headers),
    file: (path: string) => fetchFile(path),
};

type QueueListener = (v: number) => void;
type VoidListener = () => void;

let queueCount = 0;
const queueListeners = new Set<QueueListener>();
const clearListeners = new Set<VoidListener>();
const sessionListeners = new Set<VoidListener>();

export const queueSignal = {
    set: (v: number) => {
        queueCount = v;
        queueListeners.forEach((l) => l(v));
    },
    get: () => queueCount,
    subscribe: (cb: QueueListener) => {
        queueListeners.add(cb);
        return () => {
            queueListeners.delete(cb);
        };
    },
    requestClear: () => {
        clearListeners.forEach((l) => l());
    },
    onClear: (cb: VoidListener) => {
        clearListeners.add(cb);
        return () => {
            clearListeners.delete(cb);
        };
    },
    requestSessionWipe: () => {
        sessionListeners.forEach((l) => l());
    },
    onSessionWipe: (cb: VoidListener) => {
        sessionListeners.add(cb);
        return () => {
            sessionListeners.delete(cb);
        };
    },
};

type HttpMethod = 'GET' | 'POST' | 'PUT' | 'PATCH' | 'DELETE';

const QUERY_KEY_ORDER = [
    'tab',
    'blueprint_id',
    'device_id',
    'task_id',
    'q',
    'from',
    'to',
    'year',
    'page',
    'order',
    'download',
] as const;

export type QueryValues = Record<string, string | number | undefined>;

const queryKeyRank = (key: string): number => {
    const rank = (QUERY_KEY_ORDER as readonly string[]).indexOf(key);
    return rank === -1 ? QUERY_KEY_ORDER.length : rank;
};

export const toQueryString = (query: QueryValues): string =>
    new URLSearchParams(
        Object.entries(query)
            .filter((entry): entry is [string, string | number] => entry[1] !== undefined)
            .sort(([a], [b]) => queryKeyRank(a) - queryKeyRank(b))
            .map(([key, value]) => [key, String(value)]),
    ).toString();

interface EndpointDef {
    method: HttpMethod;
    path: string;
    reconcileOnConflict?: boolean;
}

const apiRegistry = {
    employee: {
        getList: { method: 'GET', path: '/employees/list' },
        getEmployee: { method: 'GET', path: '/employees/:id/show' },
        create: { method: 'POST', path: '/employees/create' },
        update: { method: 'PATCH', path: '/employees/:id/modify' },
        deactivate: { method: 'DELETE', path: '/employees/:id/deactivate' },
        reactivate: { method: 'PATCH', path: '/employees/:id/reactivate', reconcileOnConflict: true },
        uploadRecordFile: { method: 'PUT', path: '/employees/:id/types/:type/files/:filename/modify' },
        removeRecordFile: { method: 'DELETE', path: '/employees/:id/types/:type/files/:filename/remove' },
        checkUnique: { method: 'POST', path: '/employees/check' },
        getFile: { method: 'GET', path: '/employees/:id/types/:type/files/:filename/show' },
    },
    broadcast: {
        getList: { method: 'GET', path: '/broadcasts/list' },
        search: { method: 'GET', path: '/broadcasts/search' },
        create: { method: 'POST', path: '/broadcasts/create' },
        withdraw: { method: 'DELETE', path: '/broadcasts/:id/withdraw', reconcileOnConflict: true },
        discontinue: { method: 'PATCH', path: '/broadcasts/:id/discontinue', reconcileOnConflict: true },
    },
    storage: {
        getList: { method: 'GET', path: '/storage/list' },
        search: { method: 'GET', path: '/storage/search' },
        create: { method: 'POST', path: '/storage/create' },
        modify: { method: 'PUT', path: '/storage/:id/modify', reconcileOnConflict: true },
        remove: { method: 'DELETE', path: '/storage/:id/remove', reconcileOnConflict: true },
        show: { method: 'GET', path: '/storage/:id/show' },
    },
    checklist: {
        listUnplanned: { method: 'GET', path: '/checklists/unplanned/list' },
        listDelegated: { method: 'GET', path: '/checklists/delegated/list' },
        listRepeating: { method: 'GET', path: '/checklists/repeating/list' },
        search: { method: 'GET', path: '/checklists/:type/search' },
        blueprintList: { method: 'GET', path: '/checklists/repeating/blueprint/list' },
        create: { method: 'POST', path: '/checklists/create', reconcileOnConflict: true },
        complete: { method: 'PATCH', path: '/checklists/:id/complete', reconcileOnConflict: true },
        verify: { method: 'PATCH', path: '/checklists/delegated/:id/verify', reconcileOnConflict: true },
        postpone: { method: 'PATCH', path: '/checklists/:id/postpone', reconcileOnConflict: true },
        remarks: { method: 'PATCH', path: '/checklists/:id/remarks', reconcileOnConflict: true },
        repeatingRemarks: { method: 'PATCH', path: '/checklists/repeating/:id/remarks', reconcileOnConflict: true },
        withdraw: { method: 'DELETE', path: '/checklists/:id/withdraw', reconcileOnConflict: true },
        discontinue: { method: 'DELETE', path: '/checklists/repeating/:id/discontinue', reconcileOnConflict: true },
        revision: { method: 'PATCH', path: '/checklists/delegated/:id/revision', reconcileOnConflict: true },
    },
    note: {
        save: { method: 'PUT', path: '/employees/me/note/modify' },
    },
    timetable: {
        listWeeks: { method: 'GET', path: '/timetables/weeks/list' },
        listHolidays: { method: 'GET', path: '/timetables/holidays/list' },
        listClosures: { method: 'GET', path: '/timetables/closures/list' },
        listLeaves: { method: 'GET', path: '/timetables/leaves/list' },
        createClosure: { method: 'POST', path: '/timetables/closures/create' },
        updateClosure: { method: 'PUT', path: '/timetables/closures/:id/modify' },
        withdrawClosure: { method: 'DELETE', path: '/timetables/closures/:id/withdraw' },
        createLeave: { method: 'POST', path: '/timetables/leaves/create' },
        updateLeave: { method: 'PUT', path: '/timetables/leaves/:id/modify' },
        withdrawLeave: { method: 'DELETE', path: '/timetables/leaves/:id/withdraw' },
        updateWeek: { method: 'PUT', path: '/timetables/weeks/:day/modify' },
        updateHoliday: { method: 'PUT', path: '/timetables/holidays/:id/modify' },
    },
    attendance: {
        listDevices: { method: 'GET', path: '/attendance/devices/list' },
        searchDevices: { method: 'GET', path: '/attendance/devices/search' },
        listRecordDeviceOptions: { method: 'GET', path: '/attendance/records/device-options' },
        createDevice: { method: 'POST', path: '/attendance/devices/create', reconcileOnConflict: true },
        updateDevice: { method: 'PUT', path: '/attendance/devices/:id/modify', reconcileOnConflict: true },
        removeDevice: { method: 'DELETE', path: '/attendance/devices/:id/remove', reconcileOnConflict: true },
        pairDevice: { method: 'POST', path: '/attendance/devices/:id/code/generate' },
        listDeviceScreensavers: { method: 'GET', path: '/attendance/devices/:id/screensavers' },
        createDeviceScreensaver: { method: 'POST', path: '/attendance/devices/:id/screensavers/create' },
        modifyDeviceScreensaver: {
            method: 'PUT',
            path: '/attendance/devices/:id/screensavers/:filename/modify',
        },
        removeDeviceScreensaver: {
            method: 'DELETE',
            path: '/attendance/devices/:id/screensavers/:filename/remove',
        },
        listRecords: { method: 'GET', path: '/attendance/records/:employeeId/list' },
    },
    chainlist: {
        formsList: { method: 'GET', path: '/chainlists/forms/list' },
        formsSearch: { method: 'GET', path: '/chainlists/forms/search' },
        internalFormShow: {
            method: 'GET',
            path: '/chainlists/projects/:projectId/blueprints/:blueprintId/timeline/form/show',
        },
        formUpload: {
            method: 'POST',
            path: '/chainlists/projects/:projectId/blueprints/:blueprintId/types/:type/create',
            reconcileOnConflict: true,
        },
        formFileRemove: {
            method: 'DELETE',
            path: '/chainlists/projects/:projectId/blueprints/:blueprintId/types/:type/files/:filename/remove',
            reconcileOnConflict: true,
        },
        taskAction: {
            method: 'PATCH',
            path: '/chainlists/projects/:projectId/tasks/:taskId/action',
            reconcileOnConflict: true,
        },
        taskDoer: {
            method: 'PATCH',
            path: '/chainlists/projects/:projectId/tasks/:taskId/doer',
            reconcileOnConflict: true,
        },
        taskRemarks: {
            method: 'PATCH',
            path: '/chainlists/projects/:projectId/tasks/:taskId/remarks',
            reconcileOnConflict: true,
        },
        taskUpload: {
            method: 'POST',
            path: '/chainlists/projects/:projectId/blueprints/:blueprintId/rows/:rowId/steps/:stepId/types/:type/create',
            reconcileOnConflict: true,
        },
        taskFileRemove: {
            method: 'DELETE',
            path: '/chainlists/projects/:projectId/blueprints/:blueprintId/steps/:stepId/types/:type/files/:filename/remove',
            reconcileOnConflict: true,
        },
        timelineOptions: { method: 'GET', path: '/chainlists/timeline/options' },
        timelineListRows: { method: 'GET', path: '/chainlists/timeline/projects/:projectId/list' },
        timelineListMoreRows: { method: 'GET', path: '/chainlists/timeline/projects/:projectId/list' },
        timelineSearchRows: { method: 'GET', path: '/chainlists/timeline/projects/:projectId/search' },
        timelineSearchMoreRows: { method: 'GET', path: '/chainlists/timeline/projects/:projectId/search' },
        timelineRowCreate: {
            method: 'POST',
            path: '/chainlists/projects/:projectId/blueprints/:blueprintId/timeline/form/create',
            reconcileOnConflict: true,
        },
        timelineRowRemove: {
            method: 'DELETE',
            path: '/chainlists/timeline/projects/:projectId/rows/:rowId/remove',
            reconcileOnConflict: true,
        },
        workspaceListTasks: { method: 'GET', path: '/chainlists/workspace/list' },
        workspaceListMoreTasks: { method: 'GET', path: '/chainlists/workspace/list' },
        workspaceSearchTasks: { method: 'GET', path: '/chainlists/workspace/search' },
        workspaceSearchMoreTasks: {
            method: 'GET',
            path: '/chainlists/workspace/search',
        },
        publicFormShow: {
            method: 'GET',
            path: '/chainlists/projects/:projectId/blueprints/:blueprintId/form/show',
        },
        publicFormCreate: {
            method: 'POST',
            path: '/chainlists/projects/:projectId/blueprints/:blueprintId/form/create',
        },
        publicFormUpload: {
            method: 'POST',
            path: '/chainlists/projects/:projectId/blueprints/:blueprintId/types/:type/create',
        },
    },
    pipeline: {
        projectFormSetting: {
            method: 'PUT',
            reconcileOnConflict: true,
            path: '/pipelines/projects/:projectId/blueprint/:blueprintId/form/setting',
        },
        blueprintOptions: { method: 'GET', path: '/pipelines/blueprints/options' },
        listBlueprints: { method: 'GET', path: '/pipelines/blueprints/list' },
        searchBlueprints: { method: 'GET', path: '/pipelines/blueprints/search' },
        createBlueprint: { method: 'POST', path: '/pipelines/blueprints/create', reconcileOnConflict: true },
        importBlueprints: { method: 'POST', path: '/pipelines/blueprints/import', reconcileOnConflict: true },
        updateBlueprint: {
            method: 'PUT',
            path: '/pipelines/blueprints/:blueprintId/modify',
            reconcileOnConflict: true,
        },
        removeBlueprint: {
            method: 'DELETE',
            path: '/pipelines/blueprints/:blueprintId/remove',
            reconcileOnConflict: true,
        },
        updateBlueprintForm: {
            method: 'PUT',
            path: '/pipelines/blueprints/:blueprintId/form/modify',
            reconcileOnConflict: true,
        },
        createStep: {
            method: 'POST',
            path: '/pipelines/blueprints/:blueprintId/steps/create',
            reconcileOnConflict: true,
        },
        updateStep: {
            method: 'PUT',
            path: '/pipelines/blueprints/:blueprintId/steps/:stepId/modify',
            reconcileOnConflict: true,
        },
        removeStep: {
            method: 'DELETE',
            path: '/pipelines/blueprints/:blueprintId/steps/:stepId/remove',
            reconcileOnConflict: true,
        },
        swapSteps: {
            method: 'PATCH',
            path: '/pipelines/blueprints/:blueprintId/steps/swap',
            reconcileOnConflict: true,
        },
        moveSteps: {
            method: 'PATCH',
            path: '/pipelines/blueprints/:blueprintId/steps/move',
            reconcileOnConflict: true,
        },
        listProjects: { method: 'GET', path: '/pipelines/projects/list' },
        searchProjects: { method: 'GET', path: '/pipelines/projects/search' },
        createProjects: { method: 'POST', path: '/pipelines/projects/create', reconcileOnConflict: true },
        updateProject: { method: 'PUT', path: '/pipelines/projects/:id/modify', reconcileOnConflict: true },
        removeProject: { method: 'DELETE', path: '/pipelines/projects/:id/remove', reconcileOnConflict: true },
        listRepeating: { method: 'GET', path: '/pipelines/repeating/list' },
        searchRepeating: { method: 'GET', path: '/pipelines/repeating/search' },
        checkRepeatingLimit: {
            method: 'GET',
            path: '/pipelines/repeating/check/projects/:projectId/frequencies/:frequency',
        },
        createRepeating: { method: 'POST', path: '/pipelines/repeating/create', reconcileOnConflict: true },
        discontinueRepeating: {
            method: 'DELETE',
            path: '/pipelines/repeating/:id/discontinue',
            reconcileOnConflict: true,
        },
    },
    performance: {
        listLeaderboard: { method: 'GET', path: '/performance/leaderboard/list' },
        analyze: { method: 'GET', path: '/performance/analyze/:employeeId/show' },
        listDisputes: { method: 'GET', path: '/performance/disputes/:employeeId/list' },
        searchDisputes: { method: 'GET', path: '/performance/disputes/:employeeId/search' },
        listDiscredits: { method: 'GET', path: '/performance/discredits/:deducteeId/list' },
        searchDiscredits: { method: 'GET', path: '/performance/discredits/:deducteeId/search' },
        createDiscredits: { method: 'POST', path: '/performance/discredits/create' },
        updateDiscredit: { method: 'PUT', path: '/performance/discredits/:id/modify', reconcileOnConflict: true },
        withdrawDiscredit: {
            method: 'DELETE',
            path: '/performance/discredits/:id/withdraw',
            reconcileOnConflict: true,
        },
    },
    auth: {
        pinVerify: { method: 'POST', path: '/authenticate/pin/verify' },
        pinRequestOtp: { method: 'POST', path: '/authenticate/pin/otp/request' },
        pinVerifyOtp: { method: 'POST', path: '/authenticate/pin/otp/verify' },
        pinReset: { method: 'POST', path: '/authenticate/pin/reset' },
        pinRemove: { method: 'POST', path: '/authenticate/pin/remove' },
        requestOtp: { method: 'POST', path: '/authenticate/otp/request' },
        verifyOtp: { method: 'POST', path: '/authenticate/otp/verify' },
        signout: { method: 'POST', path: '/authenticate/token/revoke' },
    },
} as const satisfies Record<string, Record<string, EndpointDef>>;

type ApiRegistry = typeof apiRegistry;

type EndpointIds<T> = { [K in keyof T & string]: T[K] extends EndpointDef ? `${K}` : EndpointIds<T[K]> };

function buildEndpointIds<T extends object>(tree: T, prefix: string): unknown {
    const ids: Record<string, unknown> = {};
    for (const key of Object.keys(tree)) {
        const value = (tree as Record<string, unknown>)[key];
        const id = prefix ? `${prefix}.${key}` : key;
        ids[key] =
            value && typeof value === 'object' && 'method' in value && 'path' in value
                ? id
                : buildEndpointIds(value as object, id);
    }
    return ids;
}

export const ApiEndpoint = buildEndpointIds(apiRegistry, '') as EndpointIds<ApiRegistry>;

type DeepLeafValues<T> = T extends string ? T : { [K in keyof T]: DeepLeafValues<T[K]> }[keyof T];
export type ApiEndpoint = DeepLeafValues<EndpointIds<ApiRegistry>>;

const flatRegistry: Record<string, EndpointDef> = {};
(function flattenRegistry(tree: object, prefix: string): void {
    for (const key of Object.keys(tree)) {
        const value = (tree as Record<string, unknown>)[key];
        const id = prefix ? `${prefix}.${key}` : key;
        if (value && typeof value === 'object' && 'method' in value && 'path' in value) {
            flatRegistry[id] = value as EndpointDef;
        } else {
            flattenRegistry(value as object, id);
        }
    }
})(apiRegistry, '');

function resolveEndpoint(endpoint: ApiEndpoint): EndpointDef {
    return flatRegistry[endpoint]!;
}

function resolvePath(path: string, params?: Record<string, string>): string {
    if (!params) return path;
    return path.replace(/:([A-Za-z_][A-Za-z0-9_]*)/g, (match, key: string) => params[key] ?? match);
}

export function endpointPath(endpoint: ApiEndpoint, params?: Record<string, string>): string {
    return resolvePath(resolveEndpoint(endpoint).path, params);
}

const isRetryableOperationFailure = ({ httpStatus }: ApiResponse): boolean =>
    httpStatus === undefined || [408, 429, 502, 503, 504].includes(httpStatus);

export async function apiCall<T = unknown>(
    endpoint: ApiEndpoint,
    options?: {
        body?: unknown;
        params?: Record<string, string>;
        query?: QueryValues;
        includeAuth?: boolean;
        headers?: Record<string, string>;
        queueOnOffline?: boolean;
        replaceQueued?: boolean;
        optimisticIds?: string[];
    },
): Promise<ApiResponse<T>> {
    const { method, path: rawPath } = resolveEndpoint(endpoint);
    const path = resolvePath(rawPath, options?.params);
    const url = options?.query ? `${path}?${toQueryString(options.query)}` : path;
    const includeAuth = options?.includeAuth ?? true;
    const body = method === 'GET' || method === 'DELETE' ? undefined : options?.body;
    const headers = method === 'GET' ? options?.headers : withIdempotencyKey(options?.headers);
    const res = await request<T>(url, method, body, includeAuth, headers);
    if (!res.success && options?.queueOnOffline && isRetryableOperationFailure(res)) {
        const op = {
            endpoint,
            body: options.body,
            params: options.params,
            query: options.query,
            includeAuth,
            headers,
            optimisticIds: options.optimisticIds,
        };
        await (options.replaceQueued ? operationQueue.addOrReplace(op) : operationQueue.add(op));
        return { ...res, queued: true };
    }
    return res;
}

export async function apiUpload<T = unknown>(
    endpoint: ApiEndpoint,
    formData: FormData,
    params?: Record<string, string>,
    includeAuth = true,
    headers?: Record<string, string>,
): Promise<ApiResponse<T>> {
    const { method, path: rawPath } = resolveEndpoint(endpoint);
    return api.upload<T>(resolvePath(rawPath, params), formData, method, includeAuth, headers);
}

interface StoredOp {
    id: string;
    endpoint: ApiEndpoint;
    body?: unknown;
    params?: Record<string, string>;
    query?: QueryValues;
    includeAuth?: boolean;
    headers?: Record<string, string>;
    optimisticIds?: string[];
    fail_count: number;
    created_at: number;
    updated_at: number;
}

export interface OperationReconciliation {
    endpoint: ApiEndpoint;
    params?: Record<string, string>;
    status: 204 | 404 | 409;
    optimisticIds?: string[];
    data?: unknown;
}

const QUEUE_STORE = 'SystemQueue';
const MAX_FAILURES = 5;
const RETRY_DELAY_MS = 30_000;

const newOpId = (): string => newCuid();

class OperationQueueManager {
    private running = false;
    private runAgain = false;
    private retryTimer: ReturnType<typeof setTimeout> | null = null;
    private employeeId: string | null = null;
    private channel = typeof BroadcastChannel !== 'undefined' ? new BroadcastChannel(QUEUE_STORE) : null;

    private reconciliationListeners = new Map<
        (event: OperationReconciliation) => void,
        (event: OperationReconciliation) => boolean
    >();
    private pendingReconciliations: OperationReconciliation[] = [];

    onReconciliation(
        listener: (event: OperationReconciliation) => void,
        accepts: (event: OperationReconciliation) => boolean = () => true,
    ): () => void {
        this.reconciliationListeners.set(listener, accepts);
        this.pendingReconciliations = this.pendingReconciliations.filter((event) => {
            if (!accepts(event)) return true;
            listener(event);
            return false;
        });
        return () => {
            this.reconciliationListeners.delete(listener);
        };
    }

    reconcile(op: Pick<StoredOp, 'endpoint' | 'params' | 'optimisticIds'>, result: ApiResponse): boolean {
        const status = result.httpStatus;
        if (!resolveEndpoint(op.endpoint).reconcileOnConflict || (status !== 204 && status !== 404 && status !== 409)) {
            return false;
        }
        const event: OperationReconciliation = {
            endpoint: op.endpoint,
            params: op.params,
            status,
            optimisticIds: op.optimisticIds,
            data: result.data,
        };
        const listeners = [...this.reconciliationListeners].filter(([, accepts]) => accepts(event));
        if (listeners.length) listeners.forEach(([listener]) => listener(event));
        else this.pendingReconciliations.push(event);
        return true;
    }

    setEmployeeId(employeeId: string | null): void {
        if (this.employeeId === employeeId) return;
        this.employeeId = employeeId;
        this.pendingReconciliations = [];
        if (this.retryTimer !== null) {
            clearTimeout(this.retryTimer);
            this.retryTimer = null;
        }
        if (employeeId) void this.process();
    }

    async add(op: Omit<StoredOp, 'id' | 'fail_count' | 'created_at' | 'updated_at'>): Promise<void> {
        const employeeId = this.employeeId;
        if (!employeeId) return;
        await putRecord<StoredOp>(employeeId, QUEUE_STORE, { ...op, id: newOpId(), fail_count: 0 });
        this.notifyChanged();
        this.kickProcess();
    }

    async addOrReplace(
        op: Omit<StoredOp, 'id' | 'fail_count' | 'created_at' | 'updated_at'>,
        expectedEmployeeId?: string,
    ): Promise<void> {
        const employeeId = this.employeeId;
        if (!employeeId || (expectedEmployeeId !== undefined && expectedEmployeeId !== employeeId)) return;
        await replaceQueuedOperation(employeeId, { ...op, id: newOpId(), fail_count: 0 });
        this.notifyChanged();
        this.kickProcess();
    }

    resume(): void {
        this.kickProcess();
    }

    async hasPending(): Promise<boolean> {
        if (!this.employeeId) return false;
        const ops = await getAllRecords<StoredOp>(this.employeeId, QUEUE_STORE);
        return ops.length > 0;
    }

    async clear(): Promise<void> {
        const employeeId = this.employeeId;
        if (!employeeId) return;
        await clearStore(employeeId, QUEUE_STORE);
        this.notifyChanged();
    }

    onChange(handler: () => void): () => void {
        if (!this.channel) return () => {};
        const listener = () => handler();
        this.channel.addEventListener('message', listener);
        return () => this.channel?.removeEventListener('message', listener);
    }

    private notifyChanged(): void {
        this.channel?.postMessage('changed');
    }

    private kickProcess(): void {
        if (this.retryTimer !== null) {
            clearTimeout(this.retryTimer);
            this.retryTimer = null;
        }
        void this.process();
    }

    private scheduleRetry(): void {
        if (this.retryTimer !== null) return;
        this.retryTimer = setTimeout(() => {
            this.retryTimer = null;
            void this.process();
        }, RETRY_DELAY_MS);
    }

    private async process(): Promise<void> {
        const employeeId = this.employeeId;
        if (!employeeId) return;
        if (this.running) {
            this.runAgain = true;
            return;
        }
        this.runAgain = false;
        this.running = true;
        let hadFailure = false;
        try {
            const queue = (await getAllRecords<StoredOp>(employeeId, QUEUE_STORE)).sort(
                (a, b) => a.created_at - b.created_at,
            );
            for (const op of queue) {
                if (this.employeeId !== employeeId) break;
                try {
                    const result = await this.execute(op);
                    if (this.employeeId !== employeeId) break;
                    if (!result.success && isRetryableOperationFailure(result)) {
                        hadFailure = true;
                        break;
                    }
                    if (!this.reconcile(op, result) && !result.success)
                        throwOnFailure(result, 'Failed to sync changes');
                    await deleteRecords(employeeId, QUEUE_STORE, [op.id]);
                    this.notifyChanged();
                } catch (err) {
                    hadFailure = true;
                    const failCount = op.fail_count + 1;
                    console.error(`[Queue] ${op.endpoint} failed (attempt ${failCount}/${MAX_FAILURES})`, err);
                    if (failCount >= MAX_FAILURES) {
                        console.error(`[Queue] ${op.endpoint} dropped after ${MAX_FAILURES} failed attempts`);
                        await deleteRecords(employeeId, QUEUE_STORE, [op.id]);
                    } else {
                        await updateQueuedFailure(employeeId, op.id, failCount);
                    }
                    this.notifyChanged();
                }
            }
        } finally {
            this.running = false;
        }
        if (this.runAgain) void this.process();
        else if (hadFailure && this.employeeId === employeeId) this.scheduleRetry();
    }

    private async execute(
        op: Pick<StoredOp, 'endpoint' | 'body' | 'params' | 'query' | 'includeAuth' | 'headers'>,
    ): Promise<ApiResponse> {
        return apiCall(op.endpoint, {
            body: op.body,
            params: op.params,
            query: op.query,
            includeAuth: op.includeAuth,
            headers: op.headers,
        });
    }

    async runOrQueue(
        endpoint: ApiEndpoint,
        body?: unknown,
        params?: Record<string, string>,
        options?: { query?: QueryValues; includeAuth?: boolean; optimisticIds?: string[] },
    ): Promise<'reconciled' | void> {
        const query = options?.query;
        const includeAuth = options?.includeAuth;
        const op = {
            endpoint,
            body,
            params,
            query,
            includeAuth,
            headers: withIdempotencyKey(),
            optimisticIds: options?.optimisticIds,
        };
        const res = await this.execute(op);
        if (this.reconcile(op, res)) return 'reconciled';
        if (res.success) return;
        if (isRetryableOperationFailure(res)) {
            await this.add(op);
            return;
        }
        throwOnFailure(res, 'Failed to sync changes');
    }
}

export const operationQueue = new OperationQueueManager();
