import { useState, useCallback, useMemo, useRef, useEffect } from 'react';
import { apiInterceptor, operationQueue } from 'services/apiClient';
import { useLocalStorage, LocalKey } from 'hooks/useLocalStorage';
import { useProtectedFile } from 'hooks/useProtectedFile';
import { AuthService } from 'services/AuthService';
import { LoginMode } from 'components/Dialog/LoginDialog';
import { DEFAULT_COUNTDOWN_MS } from 'components/Dialog/RestrictDialog/RestrictDialog.model';
import type { AuthContextValue, AuthUser, Permission } from './AuthProvider.types';

type RestrictionType = 'quota' | 'session_limit' | 'clock_skew' | 'server_down';

interface RestrictionRecord {
    type: RestrictionType;
    message: string;
    releaseAt: number;
}

type Restrictions = Partial<Record<RestrictionType, RestrictionRecord>>;
type Storage = ReturnType<typeof useLocalStorage>;

function readRestrictions(storage: Storage): Restrictions {
    try {
        const raw = JSON.parse(storage.get(LocalKey.auth.restrict, 'null')) as Restrictions | RestrictionRecord | null;
        if (!raw || typeof raw !== 'object') return {};
        const records = 'type' in raw ? [raw] : Object.values(raw);
        const active: Restrictions = {};
        for (const record of records) {
            if (
                record &&
                ['quota', 'session_limit', 'clock_skew', 'server_down'].includes(record.type) &&
                typeof record.message === 'string' &&
                Number.isFinite(record.releaseAt) &&
                record.releaseAt > Date.now()
            )
                active[record.type] = record;
        }
        return active;
    } catch {
        return {};
    }
}

export function useAuthViewModel() {
    const storage = useLocalStorage();
    const [user, setUser] = useState<AuthUser | null>(null);
    const [permissions, setPermissions] = useState<Permission[] | undefined>(undefined);
    const [pendingPermissions, setPendingPermissions] = useState<Permission[] | null>(null);

    const [loginOpen, setLoginOpen] = useState(false);
    const [loginMode, setLoginMode] = useState<typeof LoginMode.OTP_GENERATE | typeof LoginMode.OTP_VERIFY>(
        LoginMode.OTP_GENERATE,
    );
    const [loginError, setLoginError] = useState(false);
    const [phoneRejected, setPhoneRejected] = useState(false);
    const [loginPhone, setLoginPhone] = useState('');
    const [loginServerMessage, setLoginServerMessage] = useState('');
    const [loginErrorKey, setLoginErrorKey] = useState(0);
    const [otpExpiresAt, setOtpExpiresAt] = useState<number | undefined>(undefined);

    const [restrictions, setRestrictions] = useState<Restrictions>(() => readRestrictions(storage));
    const restrictionsRef = useRef(restrictions);
    const [sessionLimitDismissed, dismissSessionLimit] = useState(false);
    const setRestriction = useCallback(
        (type: RestrictionType, record: RestrictionRecord | null) => {
            const current = restrictionsRef.current;
            const next = { ...current };
            if (record) {
                if (current[type] && current[type].releaseAt > Date.now()) return;
                if (!Number.isFinite(record.releaseAt) || record.releaseAt <= Date.now()) return;
                next[type] = record;
            } else {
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
        (serverMessage = '') => {
            apiInterceptor.forceExpire();
            const active = readRestrictions(storage);
            delete active.session_limit;
            storage.clear();
            if (Object.keys(active).length) storage.set(LocalKey.auth.restrict, JSON.stringify(active));
            restrictionsRef.current = active;
            setRestrictions(active);

            setUser(null);
            setPermissions(undefined);
            setPendingPermissions(null);
            setLoginMode(LoginMode.OTP_GENERATE);
            setLoginPhone('');
            setLoginServerMessage(serverMessage);
            setOtpExpiresAt(undefined);
            setLoginError(false);
            setPhoneRejected(false);
            setLoginOpen(true);
        },
        [storage],
    );

    const logout = useCallback(() => {
        void AuthService.logout();
        resetAuthState();
        try {
            const ch = new BroadcastChannel('app:auth');
            ch.postMessage({ type: 'logout' });
            ch.close();
        } catch {}
    }, [resetAuthState]);

    const applySession = useCallback((session: { employee: AuthUser; permissions: Permission[] }) => {
        apiInterceptor.resetSession();
        setLoginOpen(false);
        setUser(session.employee);
        setPermissions(session.permissions);
    }, []);

    const attemptSessionRefresh = useCallback(() => {
        return AuthService.refreshToken().then((result) => {
            if (result.success) {
                applySession(result.session);
                return;
            }
            if (result.networkError) return;
            apiInterceptor.forceExpire();
            setLoginOpen(true);
        });
    }, [applySession]);

    const sessionInitRef = useRef(false);
    useEffect(() => {
        if (sessionInitRef.current) return;
        sessionInitRef.current = true;

        const phone = storage.get(LocalKey.auth.phone, '');
        // eslint-disable-next-line react-hooks/set-state-in-effect
        if (phone) setLoginPhone(phone);

        void attemptSessionRefresh();
    }, [attemptSessionRefresh, storage]);

    useEffect(() => {
        const channel = new BroadcastChannel('app:auth');
        channel.onmessage = (event) => {
            if (event.data?.type !== 'logout') return;
            resetAuthState();
        };
        return () => channel.close();
    }, [resetAuthState]);

    useEffect(() => {
        apiInterceptor.setTokenRefresher(() =>
            AuthService.refreshToken().then((r) => {
                if (r.success) applySession(r.session);
                return r.success;
            }),
        );

        const unsubRateLimit = apiInterceptor.subscribeRateLimit((releasedAt, message, sessionLimit) => {
            const type = sessionLimit ? 'session_limit' : 'quota';
            setRestriction(type, { type, message, releaseAt: releasedAt.getTime() });
            if (sessionLimit) dismissSessionLimit(false);
        });
        const unsubClockSkew = apiInterceptor.subscribeClockSkew((message) => {
            if (message !== null)
                setRestriction('clock_skew', {
                    type: 'clock_skew',
                    message,
                    releaseAt: Date.now() + DEFAULT_COUNTDOWN_MS,
                });
        });
        const unsubServerDown = apiInterceptor.subscribeServerDown((isDown) => {
            if (isDown)
                setRestriction('server_down', {
                    type: 'server_down',
                    message: "Can't reach the server right now, please wait before trying again.",
                    releaseAt: Date.now() + DEFAULT_COUNTDOWN_MS,
                });
        });

        const unsubSessionExpired = apiInterceptor.subscribeSessionExpired(logout);

        return () => {
            unsubRateLimit();
            unsubClockSkew();
            unsubServerDown();
            unsubSessionExpired();
        };
    }, [applySession, logout, setRestriction]);

    const restriction =
        restrictions.server_down ??
        restrictions.clock_skew ??
        restrictions.quota ??
        (sessionLimitDismissed ? undefined : restrictions.session_limit);
    const releasedAt = useMemo(() => (restriction ? new Date(restriction.releaseAt) : null), [restriction]);
    const handleExhaust = useCallback(() => {
        if (!restriction) return;
        setRestriction(restriction.type, null);
        if (restriction.type === 'server_down') void attemptSessionRefresh();
    }, [restriction, setRestriction, attemptSessionRefresh]);

    const handleLogin = async (phone: string): Promise<boolean> => {
        setLoginPhone(phone);
        storage.set(LocalKey.auth.phone, phone);
        setPhoneRejected(false);
        setLoginError(false);
        try {
            const res = await AuthService.requestOTP({ phone });
            if (!res.success) {
                setLoginServerMessage(res.message);
                setLoginError(true);
                setPhoneRejected(res.phoneRejected);
                setLoginMode(LoginMode.OTP_GENERATE);
                setLoginErrorKey((k) => k + 1);
                return false;
            }
            setOtpExpiresAt(res.expiresAt);
            setLoginServerMessage(res.message);
            setLoginMode(LoginMode.OTP_VERIFY);
            return true;
        } catch {
            setLoginServerMessage('Something went wrong. Please try again.');
            setLoginMode(LoginMode.OTP_GENERATE);
            setLoginErrorKey((k) => k + 1);
            return false;
        }
    };

    const handleVerify = async (otp: string): Promise<boolean> => {
        try {
            setLoginError(false);
            const res = await AuthService.verifyOTP({ phone: loginPhone, otp });
            if (!res.success || !res.session) {
                setLoginServerMessage(res.message);
                if (res.expired) {
                    setLoginMode(LoginMode.OTP_GENERATE);
                    setOtpExpiresAt(undefined);
                    return true;
                }
                setLoginError(true);
                return false;
            }
            storage.remove(LocalKey.auth.pinUnlock);
            applySession(res.session);
            setLoginOpen(false);
            setOtpExpiresAt(undefined);
            return true;
        } catch {
            setLoginServerMessage('Something went wrong. Please try again.');
            setLoginError(true);
            return false;
        }
    };

    const setNote = useCallback((note: string) => setUser((u) => (u ? { ...u, note } : null)), []);
    const updateUser = useCallback((fields: Partial<AuthUser>) => setUser((u) => (u ? { ...u, ...fields } : null)), []);

    const contextValue: AuthContextValue = useMemo(
        () => ({
            user: resolvedUser,
            permissions,
            pendingPermissions,
            logout,
            setNote,
            setPermissions,
            setPendingPermissions,
            updateUser,
        }),
        [resolvedUser, permissions, pendingPermissions, logout, setNote, setPermissions, updateUser],
    );

    const loginDialog = {
        isOpen: loginOpen,
        mode: loginMode,
        phone: loginPhone,
        otpExpiresAt,
        textData: { serverMessage: loginServerMessage, error: loginError, phoneRejected },
        errorKey: loginErrorKey,
        onLogin: handleLogin,
        onVerify: handleVerify,
        onBack: () => {
            setLoginMode(LoginMode.OTP_GENERATE);
            setOtpExpiresAt(undefined);
            setLoginServerMessage('');
            setLoginError(false);
            setPhoneRejected(false);
        },
        onExpire: () => {
            setLoginMode(LoginMode.OTP_GENERATE);
            setOtpExpiresAt(undefined);
            setLoginServerMessage('Your OTP was expired.');
        },
    };

    const restrictDialog = {
        isOpen: Boolean(restriction),
        mode: restriction?.type === 'clock_skew' ? LoginMode.TIME_DILATION : LoginMode.RATE_LIMIT,
        textData: { serverMessage: restriction?.message ?? '' },
        releasedAt,
        onExpire: handleExhaust,
        onBack: restriction?.type === 'session_limit' ? () => dismissSessionLimit(true) : undefined,
    };

    return { contextValue, loginDialog, restrictDialog };
}
