import { useState, useCallback, useMemo, useRef, useEffect } from 'react';
import { apiInterceptor, AVAILABILITY_MESSAGES, operationQueue } from 'services/apiClient';
import type { AvailabilityIssue } from 'services/apiClient';
import { useLocalStorage, LocalKey } from 'hooks/useLocalStorage';
import { useProtectedFile } from 'hooks/useProtectedFile';
import { AuthService } from 'services/AuthService';
import { SigninMode } from 'components/Dialog/SigninDialog';
import { DEFAULT_COUNTDOWN_MS } from 'components/Dialog/RestrictDialog/RestrictDialog.model';
import type { AuthContextValue, AuthUser, Permission } from './AuthProvider.types';

type RestrictionType = 'quota' | 'clock_skew' | AvailabilityIssue;

interface RestrictionRecord {
    type: RestrictionType;
    message: string;
    releaseAt: number;
}

type Restrictions = Partial<Record<RestrictionType, RestrictionRecord>>;
type Storage = ReturnType<typeof useLocalStorage>;

function readRestrictions(storage: Storage): Restrictions {
    try {
        type StoredRestriction = Omit<RestrictionRecord, 'type'> & { type: RestrictionType | 'session_limit' };
        const raw = JSON.parse(storage.get(LocalKey.auth.restrict, 'null')) as
            Record<string, StoredRestriction> | StoredRestriction | null;
        if (!raw || typeof raw !== 'object') return {};
        const records =
            typeof raw.type === 'string'
                ? [raw as StoredRestriction]
                : Object.values(raw as Record<string, StoredRestriction>);
        const now = Date.now();
        const active: Restrictions = {};
        for (const record of records) {
            if (
                record &&
                ['quota', 'session_limit', 'clock_skew', ...Object.keys(AVAILABILITY_MESSAGES)].includes(record.type) &&
                typeof record.message === 'string' &&
                Number.isFinite(record.releaseAt) &&
                record.releaseAt > now
            ) {
                let type = record.type === 'session_limit' ? 'quota' : record.type;
                if (type === 'server_down' && record.message === AVAILABILITY_MESSAGES.app_updating)
                    type = 'app_updating';
                if (type === 'server_down' && record.message === 'The app cannot reach the server right now.')
                    type = 'internet_down';
                const releaseAt = Math.min(record.releaseAt, now + DEFAULT_COUNTDOWN_MS);
                const message =
                    type === 'quota' || type === 'clock_skew' ? record.message : AVAILABILITY_MESSAGES[type];
                const existing = active[type];
                if (!existing || releaseAt > existing.releaseAt) active[type] = { type, releaseAt, message };
            }
        }
        return active;
    } catch {
        return {};
    }
}

export function useAuthViewModel() {
    const storage = useLocalStorage();
    const pinRevision = useRef(0);
    const [user, setUser] = useState<AuthUser | null>(null);
    const [permissions, setPermissions] = useState<Permission[] | undefined>(undefined);
    const [pendingPermissions, setPendingPermissions] = useState<Permission[] | null>(null);

    const [signinOpen, setSigninOpen] = useState(false);
    const [signinMode, setSigninMode] = useState<typeof SigninMode.OTP_GENERATE | typeof SigninMode.OTP_VERIFY>(
        SigninMode.OTP_GENERATE,
    );
    const [signinError, setSigninError] = useState(false);
    const [phoneRejected, setPhoneRejected] = useState(false);
    const [signinPhone, setSigninPhone] = useState('');
    const [signinServerMessage, setSigninServerMessage] = useState('');
    const [signinErrorKey, setSigninErrorKey] = useState(0);
    const [otpExpiresAt, setOtpExpiresAt] = useState<number | undefined>(undefined);

    const [restrictions, setRestrictions] = useState<Restrictions>(() => readRestrictions(storage));
    const restrictionsRef = useRef(restrictions);
    useEffect(() => {
        const active = restrictionsRef.current;
        if (Object.keys(active).length) storage.set(LocalKey.auth.restrict, JSON.stringify(active));
    }, [storage]);
    const setRestriction = useCallback(
        (type: RestrictionType, record: RestrictionRecord | null) => {
            const current = restrictionsRef.current;
            const next = { ...current };
            if (record) {
                const active = current[type];
                if (active && active.releaseAt > Date.now()) return;
                if (!Number.isFinite(record.releaseAt) || record.releaseAt <= Date.now()) return;
                next[type] = record;
            } else {
                if (!current[type]) return;
                delete next[type];
            }
            restrictionsRef.current = next;
            if (Object.keys(next).length) storage.set(LocalKey.auth.restrict, JSON.stringify(next));
            else storage.remove(LocalKey.auth.restrict);
            setRestrictions(next);
        },
        [storage],
    );

    const resolvedAvatarUrl = useProtectedFile(user?.avatar_url, user?.id);
    const resolvedUser = useMemo(
        () => (user ? { ...user, avatar_url: resolvedAvatarUrl } : null),
        [user, resolvedAvatarUrl],
    );

    useEffect(() => {
        operationQueue.setEmployeeId(user?.id ?? null);
    }, [user?.id]);

    const resetAuthState = useCallback(
        (explicitSignout = false) => {
            apiInterceptor.forceExpire();
            if (explicitSignout) {
                const active = readRestrictions(storage);
                storage.clear();
                storage.set(LocalKey.auth.signedOut, 'true');
                if (Object.keys(active).length) storage.set(LocalKey.auth.restrict, JSON.stringify(active));
                restrictionsRef.current = active;
                setRestrictions(active);
            } else {
                storage.remove(LocalKey.auth.pinUnlock);
            }

            setUser(null);
            setPermissions(undefined);
            setPendingPermissions(null);
            setSigninMode(SigninMode.OTP_GENERATE);
            setSigninPhone('');
            setSigninServerMessage('');
            setOtpExpiresAt(undefined);
            setSigninError(false);
            setPhoneRejected(false);
            setSigninOpen(true);
        },
        [storage],
    );

    const signout = useCallback(() => {
        void AuthService.signout();
        resetAuthState(true);
        try {
            const ch = new BroadcastChannel('app:auth');
            ch.postMessage({ type: 'signout' });
            ch.close();
        } catch {}
    }, [resetAuthState]);

    const applySession = useCallback(
        (session: { employee: AuthUser; permissions: Permission[] }, revision?: number) => {
            apiInterceptor.resetSession();
            setSigninOpen(false);
            const preservePin = revision !== undefined && pinRevision.current !== revision;
            setUser((current) =>
                preservePin && current?.id === session.employee.id
                    ? { ...session.employee, locked_at: current.locked_at }
                    : session.employee,
            );
            setPermissions(session.permissions);
        },
        [],
    );

    const attemptSessionRefresh = useCallback(() => {
        if (storage.get(LocalKey.auth.signedOut, '') === 'true') {
            setSigninOpen(true);
            return Promise.resolve();
        }
        const revision = pinRevision.current;
        return AuthService.refreshToken().then((result) => {
            if (storage.get(LocalKey.auth.signedOut, '') === 'true') return;
            if (result.success) {
                applySession(result.session, revision);
                return;
            }
            if (result.networkError) return;
            apiInterceptor.forceExpire();
            setSigninOpen(true);
        });
    }, [applySession, storage]);

    const sessionInitRef = useRef(false);
    useEffect(() => {
        if (sessionInitRef.current) return;
        sessionInitRef.current = true;

        const phone = storage.get(LocalKey.auth.phone, '');
        // eslint-disable-next-line react-hooks/set-state-in-effect
        if (phone) setSigninPhone(phone);

        void attemptSessionRefresh();
    }, [attemptSessionRefresh, storage]);

    useEffect(() => {
        const channel = new BroadcastChannel('app:auth');
        channel.onmessage = (event) => {
            if (event.data?.type !== 'signout') return;
            resetAuthState(true);
        };
        return () => channel.close();
    }, [resetAuthState]);

    useEffect(() => {
        apiInterceptor.setTokenRefresher(async () => {
            if (storage.get(LocalKey.auth.signedOut, '') === 'true') return false;
            const revision = pinRevision.current;
            const result = await AuthService.refreshToken();
            if (storage.get(LocalKey.auth.signedOut, '') === 'true') return false;
            if (result.success) applySession(result.session, revision);
            return !result.success && result.networkError ? 'deferred' : result.success;
        });

        const unsubRateLimit = apiInterceptor.subscribeRateLimit((releasedAt, message) => {
            setRestriction('quota', {
                type: 'quota',
                message,
                releaseAt: Math.min(releasedAt.getTime(), Date.now() + DEFAULT_COUNTDOWN_MS),
            });
        });
        const unsubClockSkew = apiInterceptor.subscribeClockSkew((message) => {
            if (message !== null)
                setRestriction('clock_skew', {
                    type: 'clock_skew',
                    message,
                    releaseAt: Date.now() + DEFAULT_COUNTDOWN_MS,
                });
        });
        const unsubAvailability = apiInterceptor.subscribeAvailability((issue) => {
            if (issue !== 'internet_down') setRestriction('internet_down', null);
            if (issue === null || issue === 'app_updating') setRestriction('server_down', null);
            if (issue === null) setRestriction('app_updating', null);
            if (issue)
                setRestriction(issue, {
                    type: issue,
                    message: AVAILABILITY_MESSAGES[issue],
                    releaseAt: Date.now() + DEFAULT_COUNTDOWN_MS,
                });
        });

        const handleOffline = () => apiInterceptor.reportAvailability('internet_down');
        const handleOnline = () => {
            setRestriction('internet_down', null);
            void attemptSessionRefresh().finally(() => operationQueue.resume());
        };
        window.addEventListener('offline', handleOffline);
        window.addEventListener('online', handleOnline);
        if (navigator.onLine === false) handleOffline();

        const unsubSessionExpired = apiInterceptor.subscribeSessionExpired(() => resetAuthState());

        return () => {
            unsubRateLimit();
            unsubClockSkew();
            unsubAvailability();
            window.removeEventListener('offline', handleOffline);
            window.removeEventListener('online', handleOnline);
            unsubSessionExpired();
        };
    }, [applySession, resetAuthState, setRestriction, storage, attemptSessionRefresh]);

    const restriction =
        restrictions.internet_down ??
        restrictions.app_updating ??
        restrictions.server_down ??
        restrictions.clock_skew ??
        restrictions.quota;
    const releasedAt = useMemo(() => (restriction ? new Date(restriction.releaseAt) : null), [restriction]);
    const handleExhaust = useCallback(() => {
        if (!restriction) return;
        setRestriction(restriction.type, null);
        if (restriction.type !== 'quota' || !signinOpen) void attemptSessionRefresh();
    }, [restriction, setRestriction, attemptSessionRefresh, signinOpen]);

    const handleSignin = async (phone: string): Promise<boolean> => {
        setSigninPhone(phone);
        storage.set(LocalKey.auth.phone, phone);
        setPhoneRejected(false);
        setSigninError(false);
        try {
            const res = await AuthService.requestOTP({ phone });
            if (!res.success) {
                setSigninServerMessage(res.message);
                setSigninError(true);
                setPhoneRejected(res.phoneRejected);
                setSigninMode(SigninMode.OTP_GENERATE);
                setSigninErrorKey((k) => k + 1);
                return false;
            }
            setOtpExpiresAt(res.expiresAt);
            setSigninServerMessage(res.message);
            setSigninMode(SigninMode.OTP_VERIFY);
            return true;
        } catch {
            setSigninServerMessage('Something went wrong. Please try again.');
            setSigninMode(SigninMode.OTP_GENERATE);
            setSigninErrorKey((k) => k + 1);
            return false;
        }
    };

    const handleVerify = async (otp: string): Promise<boolean> => {
        try {
            setSigninError(false);
            const res = await AuthService.verifyOTP({ phone: signinPhone, otp });
            if (!res.success || !res.session) {
                setSigninServerMessage(res.message);
                if (res.expired) {
                    setSigninMode(SigninMode.OTP_GENERATE);
                    setOtpExpiresAt(undefined);
                    return true;
                }
                setSigninError(true);
                return false;
            }
            storage.remove(LocalKey.auth.pinUnlock);
            storage.remove(LocalKey.auth.signedOut);
            applySession(res.session);
            setSigninOpen(false);
            setOtpExpiresAt(undefined);
            return true;
        } catch {
            setSigninServerMessage('Something went wrong. Please try again.');
            setSigninError(true);
            return false;
        }
    };

    const setNote = useCallback((note: string) => setUser((u) => (u ? { ...u, note } : null)), []);
    const updateUser = useCallback((fields: Partial<AuthUser>) => {
        if ('locked_at' in fields) pinRevision.current++;
        setUser((u) => (u ? { ...u, ...fields } : null));
    }, []);

    const authScreenOpen = signinOpen || Boolean(restriction);
    const contextValue: AuthContextValue = useMemo(
        () => ({
            user: resolvedUser,
            authScreenOpen,
            permissions,
            pendingPermissions,
            signout,
            setNote,
            setPermissions,
            setPendingPermissions,
            updateUser,
        }),
        [resolvedUser, authScreenOpen, permissions, pendingPermissions, signout, setNote, setPermissions, updateUser],
    );

    const signinDialog = {
        isOpen: signinOpen,
        mode: signinMode,
        phone: signinPhone,
        otpExpiresAt,
        textData: { serverMessage: signinServerMessage, error: signinError, phoneRejected },
        errorKey: signinErrorKey,
        onSignin: handleSignin,
        onVerify: handleVerify,
        onBack: () => {
            setSigninMode(SigninMode.OTP_GENERATE);
            setOtpExpiresAt(undefined);
            setSigninServerMessage('');
            setSigninError(false);
            setPhoneRejected(false);
        },
        onExpire: () => {
            setSigninMode(SigninMode.OTP_GENERATE);
            setOtpExpiresAt(undefined);
            setSigninServerMessage('Your OTP was expired.');
        },
    };

    const restrictDialog = {
        isOpen: Boolean(restriction),
        mode: restriction?.type === 'clock_skew' ? SigninMode.TIME_DILATION : SigninMode.RATE_LIMIT,
        textData: { serverMessage: restriction?.message ?? '' },
        releasedAt,
        onExpire: handleExhaust,
    };

    return { contextValue, signinDialog, restrictDialog };
}
