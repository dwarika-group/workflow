import { useState, useCallback, useMemo, useRef, useEffect } from 'react';
import { apiInterceptor, operationQueue } from 'services/apiClient';
import { useLocalStorage, LocalKey } from 'hooks/useLocalStorage';
import { useProtectedFile } from 'hooks/useProtectedFile';
import { AuthService } from 'services/AuthService';
import { LoginMode } from 'components/Dialog/LoginDialog';
import type { LoginDialogMode } from 'components/Dialog/LoginDialog';
import { DEFAULT_COUNTDOWN_MS } from 'components/Dialog/RestrictDialog/RestrictDialog.model';
import type { AuthContextValue, AuthUser, Permission } from './AuthProvider.types';

type RestrictionType = 'quota' | 'clock_skew' | 'server_down';

interface RestrictionRecord {
    type: RestrictionType;
    message: string;
    releaseAt: number;
}

function parseRestriction(raw: string): RestrictionRecord | null {
    if (!raw) return null;
    try {
        return JSON.parse(raw) as RestrictionRecord;
    } catch {
        return null;
    }
}

type Storage = ReturnType<typeof useLocalStorage>;

function readActiveRestriction(storage: Storage): RestrictionRecord | null {
    const record = parseRestriction(storage.get(LocalKey.auth.restrict, ''));
    if (!record) return null;
    if (record.releaseAt <= Date.now()) {
        storage.remove(LocalKey.auth.restrict);
        return null;
    }
    return record;
}

function writeRestriction(storage: Storage, type: RestrictionType, message: string, releaseAt: number): void {
    storage.set(LocalKey.auth.restrict, JSON.stringify({ type, message, releaseAt }));
}

function removeRestrictionIfType(storage: Storage, type: RestrictionType): void {
    const current = readActiveRestriction(storage);
    if (current?.type === type) storage.remove(LocalKey.auth.restrict);
}

export function useAuthViewModel() {
    const storage = useLocalStorage();
    const [user, setUser] = useState<AuthUser | null>(null);
    const [permissions, setPermissions] = useState<Permission[] | undefined>(undefined);
    const [pendingPermissions, setPendingPermissions] = useState<Permission[] | null>(null);

    const [loginOpen, setLoginOpen] = useState(false);
    const [loginMode, setLoginMode] = useState<LoginDialogMode>(LoginMode.PHONE_INPUT);
    const [loginPhone, setLoginPhone] = useState('');
    const [loginServerMessage, setLoginServerMessage] = useState('');
    const [loginErrorKey, setLoginErrorKey] = useState(0);
    const [otpExpiresAt, setOtpExpiresAt] = useState<number | undefined>(undefined);

    const [cooldownUntil, setCooldownUntil] = useState<Date | null>(null);
    const [quotaMessage, setQuotaMessage] = useState('');
    const [otpExhausted, setOtpExhausted] = useState(false);

    const [clockSkewUntil, setClockSkewUntil] = useState<Date | null>(() => {
        const record = readActiveRestriction(storage);
        return record?.type === 'clock_skew' ? new Date(record.releaseAt) : null;
    });
    const [clockSkewMessage, setClockSkewMessage] = useState(() => {
        const record = readActiveRestriction(storage);
        return record?.type === 'clock_skew' ? record.message : '';
    });

    const [serverDownUntil, setServerDownUntil] = useState<Date | null>(() => {
        const record = readActiveRestriction(storage);
        return record?.type === 'server_down' ? new Date(record.releaseAt) : null;
    });

    const loginOpenRef = useRef(loginOpen);
    useEffect(() => {
        loginOpenRef.current = loginOpen;
    }, [loginOpen]);
    const clockSkewUntilRef = useRef(clockSkewUntil);
    useEffect(() => {
        clockSkewUntilRef.current = clockSkewUntil;
    }, [clockSkewUntil]);
    const serverDownUntilRef = useRef(serverDownUntil);
    useEffect(() => {
        serverDownUntilRef.current = serverDownUntil;
    }, [serverDownUntil]);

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
            const restriction = readActiveRestriction(storage);
            storage.clear();
            if (restriction) storage.set(LocalKey.auth.restrict, JSON.stringify(restriction));

            setUser(null);
            setPermissions(undefined);
            setPendingPermissions(null);
            setLoginMode(LoginMode.PHONE_INPUT);
            setLoginPhone('');
            setLoginServerMessage(serverMessage);
            setOtpExpiresAt(undefined);
            setCooldownUntil(null);
            setQuotaMessage('');
            setOtpExhausted(false);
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

    const applySession = useCallback(
        (session: { employee: AuthUser; permissions: Permission[] }) => {
            apiInterceptor.resetSession();
            removeRestrictionIfType(storage, 'quota');
            setCooldownUntil(null);
            setOtpExhausted(false);
            setQuotaMessage('');
            setUser(session.employee);
            setPermissions(session.permissions);
        },
        [storage],
    );

    const attemptSessionRefresh = useCallback(() => {
        return AuthService.refreshToken().then((result) => {
            if (result.success) {
                applySession(result.session);
                return;
            }
            if (result.networkError) return;
            apiInterceptor.forceExpire();
            const restriction = readActiveRestriction(storage);
            if (restriction?.type === 'quota') {
                setQuotaMessage(restriction.message);
                setOtpExhausted(true);
                setCooldownUntil(new Date(restriction.releaseAt));
            } else {
                setLoginOpen(true);
            }
        });
    }, [applySession, storage]);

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

        const unsubRateLimit = apiInterceptor.subscribeRateLimit((releasedAt, message) => {
            writeRestriction(storage, 'quota', message, releasedAt.getTime());
            if (loginOpenRef.current) setOtpExhausted(true);
            setQuotaMessage(message);
            setCooldownUntil(releasedAt);
        });

        const unsubClockSkew = apiInterceptor.subscribeClockSkew((message) => {
            if (message === null) {
                removeRestrictionIfType(storage, 'clock_skew');
                setClockSkewUntil(null);
                setClockSkewMessage('');
                return;
            }
            setClockSkewMessage(message);
            if (clockSkewUntilRef.current && clockSkewUntilRef.current.getTime() > Date.now()) return;
            const releaseAt = Date.now() + DEFAULT_COUNTDOWN_MS;
            writeRestriction(storage, 'clock_skew', message, releaseAt);
            setClockSkewUntil(new Date(releaseAt));
        });

        const unsubServerDown = apiInterceptor.subscribeServerDown((isDown) => {
            if (!isDown) {
                removeRestrictionIfType(storage, 'server_down');
                setServerDownUntil(null);
                return;
            }
            if (serverDownUntilRef.current && serverDownUntilRef.current.getTime() > Date.now()) return;
            const releaseAt = Date.now() + DEFAULT_COUNTDOWN_MS;
            writeRestriction(storage, 'server_down', '', releaseAt);
            setServerDownUntil(new Date(releaseAt));
        });

        const unsubSessionExpired = apiInterceptor.subscribeSessionExpired(logout);

        return () => {
            unsubRateLimit();
            unsubClockSkew();
            unsubServerDown();
            unsubSessionExpired();
        };
    }, [applySession, logout, storage]);

    const handleExhaust = useCallback(() => {
        if (serverDownUntil !== null) {
            removeRestrictionIfType(storage, 'server_down');
            setServerDownUntil(null);
            void attemptSessionRefresh();
            return;
        }
        if (clockSkewUntil !== null) {
            removeRestrictionIfType(storage, 'clock_skew');
            setClockSkewUntil(null);
            setClockSkewMessage('');
            return;
        }
        removeRestrictionIfType(storage, 'quota');
        setCooldownUntil(null);
        if (otpExhausted) {
            setOtpExhausted(false);
            setLoginMode(LoginMode.PHONE_INPUT);
            setLoginServerMessage('');
            setLoginOpen(true);
        }
    }, [serverDownUntil, clockSkewUntil, otpExhausted, storage, attemptSessionRefresh]);

    const handleLogin = async (phone: string): Promise<boolean> => {
        setLoginPhone(phone);
        storage.set(LocalKey.auth.phone, phone);
        try {
            const res = await AuthService.requestOTP({ phone });
            if (!res.success) {
                setLoginServerMessage(res.message);
                setLoginMode(res.phoneRejected ? LoginMode.PHONE_UNKNOWN : LoginMode.PHONE_INPUT);
                setLoginErrorKey((k) => k + 1);
                return false;
            }
            setOtpExpiresAt(res.expiresAt);
            setLoginServerMessage(res.message);
            setLoginMode(LoginMode.OTP_INPUT);
            return true;
        } catch {
            setLoginServerMessage('Something went wrong. Please try again.');
            setLoginMode(LoginMode.PHONE_INPUT);
            setLoginErrorKey((k) => k + 1);
            return false;
        }
    };

    const handleVerify = async (otp: string): Promise<boolean> => {
        try {
            const res = await AuthService.verifyOTP({ phone: loginPhone, otp });
            if (!res.success || !res.session) {
                setLoginServerMessage(res.message);
                if (res.expired) {
                    setLoginMode(LoginMode.PHONE_INPUT);
                    setOtpExpiresAt(undefined);
                    return true;
                }
                setLoginMode(LoginMode.OTP_INVALID);
                return false;
            }
            storage.remove(LocalKey.auth.pinUnlock);
            applySession(res.session);
            setLoginOpen(false);
            setOtpExpiresAt(undefined);
            return true;
        } catch {
            setLoginServerMessage('Something went wrong. Please try again.');
            setLoginMode(LoginMode.OTP_INVALID);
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
        textData: { serverMessage: loginServerMessage },
        errorKey: loginErrorKey,
        onLogin: handleLogin,
        onVerify: handleVerify,
        onBack: () => {
            setLoginMode(LoginMode.PHONE_INPUT);
            setOtpExpiresAt(undefined);
            setLoginServerMessage('');
        },
        onExpire: () => {
            setLoginMode(LoginMode.PHONE_INPUT);
            setOtpExpiresAt(undefined);
            setLoginServerMessage('Your OTP was expired.');
        },
    };

    const restrictDialog = {
        isOpen: serverDownUntil !== null || clockSkewUntil !== null || cooldownUntil !== null,
        message:
            serverDownUntil !== null
                ? "Can't reach the server right now, please wait before trying again."
                : clockSkewUntil !== null
                  ? clockSkewMessage
                  : quotaMessage,
        releasedAt: serverDownUntil ?? clockSkewUntil ?? cooldownUntil,
        onExhaust: handleExhaust,
    };

    return { contextValue, loginDialog, restrictDialog };
}
