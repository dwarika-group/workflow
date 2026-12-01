import { useState, useCallback, useMemo, useRef, useEffect } from 'react';
import { apiInterceptor, APP_UPDATING_MESSAGE, operationQueue } from 'services/apiClient';
import { useLocalStorage, LocalKey } from 'hooks/useLocalStorage';
import { useProtectedFile } from 'hooks/useProtectedFile';
import { AuthService } from 'services/AuthService';
import { SigninMode } from 'components/Dialog/SigninDialog';
import { DEFAULT_COUNTDOWN_MS } from 'components/Dialog/RestrictDialog/RestrictDialog.model';
import type { AuthContextValue, AuthUser, Permission } from './AuthProvider.types';

type RestrictionType = 'quota' | 'clock_skew' | 'server_down';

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
                ['quota', 'session_limit', 'clock_skew', 'server_down'].includes(record.type) &&
                typeof record.message === 'string' &&
                Number.isFinite(record.releaseAt) &&
                record.releaseAt > now
            ) {
                const type = record.type === 'session_limit' ? 'quota' : record.type;
                const releaseAt = Math.min(record.releaseAt, now + DEFAULT_COUNTDOWN_MS);
                if (!active[type] || releaseAt > active[type].releaseAt) active[type] = { ...record, type, releaseAt };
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
                if (active && active.releaseAt > Date.now()) {
                    if (
                        type !== 'server_down' ||
                        record.message !== APP_UPDATING_MESSAGE ||
                        active.message === record.message
                    )
                        return;
                    next[type] = { ...record, releaseAt: active.releaseAt };
                } else {
                    if (!Number.isFinite(record.releaseAt) || record.releaseAt <= Date.now()) return;
                    next[type] = record;
                }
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
        (serverMessage = '') => {
            apiInterceptor.forceExpire();
            const active = readRestrictions(storage);
            storage.clear();
            storage.set(LocalKey.auth.signedOut, 'true');
            if (Object.keys(active).length) storage.set(LocalKey.auth.restrict, JSON.stringify(active));
            restrictionsRef.current = active;
            setRestrictions(active);

            setUser(null);
            setPermissions(undefined);
            setPendingPermissions(null);
            setSigninMode(SigninMode.OTP_GENERATE);
            setSigninPhone('');
            setSigninServerMessage(serverMessage);
            setOtpExpiresAt(undefined);
            setSigninError(false);
            setPhoneRejected(false);
            setSigninOpen(true);
        },
        [storage],
    );

    const signout = useCallback(() => {
        void AuthService.signout();
        resetAuthState();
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
            resetAuthState();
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
        const unsubServerDown = apiInterceptor.subscribeServerDown((isDown, message) => {
            if (isDown)
                setRestriction('server_down', {
                    type: 'server_down',
                    message: message ?? 'The app cannot reach the server right now.',
                    releaseAt: Date.now() + DEFAULT_COUNTDOWN_MS,
                });
            else setRestriction('server_down', null);
        });

        const unsubSessionExpired = apiInterceptor.subscribeSessionExpired(signout);

        return () => {
            unsubRateLimit();
            unsubClockSkew();
            unsubServerDown();
            unsubSessionExpired();
        };
    }, [applySession, signout, setRestriction, storage]);

    const restriction = restrictions.server_down ?? restrictions.clock_skew ?? restrictions.quota;
    const releasedAt = useMemo(() => (restriction ? new Date(restriction.releaseAt) : null), [restriction]);
    const handleExhaust = useCallback(() => {
        if (!restriction) return;
        setRestriction(restriction.type, null);
        if (restriction.type === 'server_down' || restriction.type === 'clock_skew') void attemptSessionRefresh();
    }, [restriction, setRestriction, attemptSessionRefresh]);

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
