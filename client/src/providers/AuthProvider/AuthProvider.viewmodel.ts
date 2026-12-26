import { useState, useCallback, useMemo, useRef, useEffect } from 'react';
import { apiInterceptor, AVAILABILITY_MESSAGES, operationQueue, queueSignal } from 'services/apiClient';
import { useLocalStorage, LocalKey } from 'hooks/useLocalStorage';
import { useProtectedFile } from 'hooks/useProtectedFile';
import { AuthService } from 'services/AuthService';
import { SigninMode } from 'components/Dialog/SigninDialog';
import { DEFAULT_COUNTDOWN_MS } from 'components/Dialog/RestrictDialog/RestrictDialog.model';
import type { AuthContextValue, AuthUser, Permission } from './AuthProvider.types';
import { Restriction } from '@shared/restriction';
import { isFlushed, readAccount, SESSION_STORAGE_KEY, writeAccount } from './authAccount';
import { TAB_SYNC_HALT, TabSyncOrder, useTabSync } from 'services/tabSync';
import type { TabSyncResult } from 'services/tabSync';

type RestrictionType = Restriction;

interface RestrictionRecord {
    type: RestrictionType;
    message: string;
    releaseAt: number;
}

type Restrictions = Partial<Record<RestrictionType, RestrictionRecord>>;
type Storage = ReturnType<typeof useLocalStorage>;

const RESTRICTION_TYPES: readonly string[] = Object.values(Restriction);

function readRestrictions(storage: Storage): Restrictions {
    try {
        const raw: unknown = JSON.parse(storage.get(LocalKey.auth.restrict, '[]'));
        if (!Array.isArray(raw)) return {};
        const now = Date.now();
        const active: Restrictions = {};
        for (const record of raw as (RestrictionRecord | null)[]) {
            if (
                record &&
                RESTRICTION_TYPES.includes(record.type) &&
                typeof record.message === 'string' &&
                Number.isFinite(record.releaseAt) &&
                record.releaseAt > now
            ) {
                const { type } = record;
                const message =
                    type === Restriction.QUOTA_EXHAUSTED || type === Restriction.CLOCK_SKEWED
                        ? record.message
                        : AVAILABILITY_MESSAGES[type];
                active[type] = { type, releaseAt: Math.min(record.releaseAt, now + DEFAULT_COUNTDOWN_MS), message };
            }
        }
        return active;
    } catch {
        return {};
    }
}

function writeRestrictions(storage: Storage, active: Restrictions) {
    const records = Object.values(active);
    if (records.length) storage.set(LocalKey.auth.restrict, JSON.stringify(records));
    else storage.remove(LocalKey.auth.restrict);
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
        writeRestrictions(storage, restrictionsRef.current);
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
            writeRestrictions(storage, next);
            setRestrictions(next);
        },
        [storage],
    );

    const resolvedAvatarUrl = useProtectedFile(user?.avatar_url, user?.id);
    const resolvedUser = useMemo(
        () => (user ? { ...user, avatar_url: resolvedAvatarUrl } : null),
        [user, resolvedAvatarUrl],
    );

    const userIdRef = useRef<string | null>(null);
    const remoteRefreshRef = useRef<Promise<void> | null>(null);
    useEffect(() => {
        userIdRef.current = user?.id ?? null;
        operationQueue.setEmployeeId(user?.id ?? null);
    }, [user?.id]);

    const clearAuthState = useCallback(() => {
        apiInterceptor.forceExpire();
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
    }, []);

    const resetAuthState = useCallback(
        (explicitSignout = false) => {
            if (explicitSignout) {
                const active = readRestrictions(storage);
                const { id, auto_lock_mode, auto_lock_ttl } = readAccount(storage);
                storage.clear([LocalKey.auth.account]);
                writeAccount(storage, { id, phone: null, flushed_at: Date.now(), auto_lock_mode, auto_lock_ttl });
                writeRestrictions(storage, active);
                restrictionsRef.current = active;
                setRestrictions(active);
            } else {
                writeAccount(storage, { locked_at: null, entered_at: null });
            }
            clearAuthState();
        },
        [storage, clearAuthState],
    );

    const signout = useCallback(() => {
        void AuthService.signout();
        resetAuthState(true);
    }, [resetAuthState]);

    const applySession = useCallback(
        (session: { employee: AuthUser; permissions: Permission[] }, revision?: number) => {
            apiInterceptor.resetSession();
            if (readAccount(storage).id !== session.employee.id)
                writeAccount(storage, {
                    id: session.employee.id,
                    locked_at: null,
                    entered_at: null,
                    active_at: null,
                    auto_lock_mode: null,
                    auto_lock_ttl: null,
                });
            setSigninOpen(false);
            const preservePin = revision !== undefined && pinRevision.current !== revision;
            setUser((current) =>
                preservePin && current?.id === session.employee.id
                    ? { ...session.employee, locked_at: current.locked_at }
                    : session.employee,
            );
            setPermissions(session.permissions);
        },
        [storage],
    );

    const attemptSessionRefresh = useCallback(() => {
        if (isFlushed(storage)) {
            setSigninOpen(true);
            return Promise.resolve();
        }
        const revision = pinRevision.current;
        return AuthService.refreshToken().then((result) => {
            if (isFlushed(storage)) return;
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

        const { phone } = readAccount(storage);
        // eslint-disable-next-line react-hooks/set-state-in-effect
        if (phone) setSigninPhone(phone);

        void attemptSessionRefresh();
    }, [attemptSessionRefresh, storage]);

    const reconcileSession = useCallback((): TabSyncResult => {
        const wipeTab = () => {
            queueSignal.requestClear();
            queueSignal.requestSessionWipe();
        };
        const { id, flushed_at } = readAccount(storage);
        if (flushed_at !== null) {
            if (!userIdRef.current) return TAB_SYNC_HALT;
            wipeTab();
            clearAuthState();
            return TAB_SYNC_HALT;
        }
        if (!id || id === userIdRef.current) return;
        if (userIdRef.current) wipeTab();
        if (!remoteRefreshRef.current)
            remoteRefreshRef.current = attemptSessionRefresh().finally(() => {
                remoteRefreshRef.current = null;
            });
        return TAB_SYNC_HALT;
    }, [clearAuthState, attemptSessionRefresh, storage]);

    useTabSync(
        TabSyncOrder.session,
        (key) => key === null || key === SESSION_STORAGE_KEY,
        (reason) => (reason === 'hide' ? undefined : reconcileSession()),
    );

    useEffect(() => {
        apiInterceptor.setTokenRefresher(async () => {
            if (isFlushed(storage)) return false;
            const revision = pinRevision.current;
            const result = await AuthService.refreshToken();
            if (isFlushed(storage)) return false;
            if (result.success) applySession(result.session, revision);
            return !result.success && result.networkError ? 'deferred' : result.success;
        });

        const unsubRateLimit = apiInterceptor.subscribeRateLimit((releasedAt, message) => {
            setRestriction(Restriction.QUOTA_EXHAUSTED, {
                type: Restriction.QUOTA_EXHAUSTED,
                message,
                releaseAt: Math.min(releasedAt.getTime(), Date.now() + DEFAULT_COUNTDOWN_MS),
            });
        });
        const unsubClockSkew = apiInterceptor.subscribeClockSkew((message) => {
            if (message !== null)
                setRestriction(Restriction.CLOCK_SKEWED, {
                    type: Restriction.CLOCK_SKEWED,
                    message,
                    releaseAt: Date.now() + DEFAULT_COUNTDOWN_MS,
                });
        });
        const unsubAvailability = apiInterceptor.subscribeAvailability((issue) => {
            if (issue !== Restriction.INTERNET_DOWN) setRestriction(Restriction.INTERNET_DOWN, null);
            if (issue === null || issue === Restriction.BUILD_OUTDATED) setRestriction(Restriction.SERVER_DOWN, null);
            if (issue === null) setRestriction(Restriction.BUILD_OUTDATED, null);
            if (issue)
                setRestriction(issue, {
                    type: issue,
                    message: AVAILABILITY_MESSAGES[issue],
                    releaseAt: Date.now() + DEFAULT_COUNTDOWN_MS,
                });
        });

        const handleOffline = () => apiInterceptor.reportAvailability(Restriction.INTERNET_DOWN);
        const handleOnline = () => {
            setRestriction(Restriction.INTERNET_DOWN, null);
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
        restrictions[Restriction.INTERNET_DOWN] ??
        restrictions[Restriction.BUILD_OUTDATED] ??
        restrictions[Restriction.SERVER_DOWN] ??
        restrictions[Restriction.CLOCK_SKEWED] ??
        restrictions[Restriction.QUOTA_EXHAUSTED];
    const releasedAt = useMemo(() => (restriction ? new Date(restriction.releaseAt) : null), [restriction]);
    const handleExhaust = useCallback(() => {
        if (!restriction) return;
        setRestriction(restriction.type, null);
        if (restriction.type !== Restriction.QUOTA_EXHAUSTED || !signinOpen) void attemptSessionRefresh();
    }, [restriction, setRestriction, attemptSessionRefresh, signinOpen]);

    const handleSignin = async (phone: string): Promise<boolean> => {
        setSigninPhone(phone);
        writeAccount(storage, { phone });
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
            const sameAccount = readAccount(storage).id === res.session.employee.id;
            writeAccount(storage, {
                id: res.session.employee.id,
                flushed_at: null,
                locked_at: null,
                entered_at: null,
                ...(sameAccount ? {} : { active_at: null, auto_lock_mode: null, auto_lock_ttl: null }),
            });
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
        mode: restriction?.type === Restriction.CLOCK_SKEWED ? SigninMode.TIME_DILATION : SigninMode.RATE_LIMIT,
        textData: { serverMessage: restriction?.message ?? '' },
        releasedAt,
        onExpire: handleExhaust,
    };

    return { contextValue, signinDialog, restrictDialog };
}
