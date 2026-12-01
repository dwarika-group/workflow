import { useToastContext } from 'providers/ToastProvider';
import { createContext, lazy, Suspense, useCallback, useContext, useEffect, useRef, useState } from 'react';
import type { ReactNode } from 'react';
import { useAuthContext } from 'providers/AuthProvider';
import { useEmployeeContext, useEmployeePresence } from 'providers/EmployeeProvider';
import { getEmployeePresence, latestEmployeeActivity } from 'providers/EmployeeProvider/employeePresence';
import { LocalKey, ScopedKey, STORAGE_KEY_PREFIX, useLocalStorage } from 'hooks/useLocalStorage';
import { useScopedStorage } from 'hooks/useScopedStorage';
import { useSocketEvents } from 'hooks/useSocketEvents';
import { PinService } from 'services/PinService';
import type { PinMetadata, PinOtpAction, PinRemoval } from 'services/PinService';
import { failureMessage } from 'services/apiClient';
import { SigninMode } from 'components/Dialog/SigninDialog/SigninDialog.model';
import { MobileStatusBar } from 'providers/LayoutProvider/MobileStatusBar';
import { DEFAULT_OFFLINE_LOCK, getOfflineSince, hasPinUnlock, readOfflineLock, readPinReceipt } from './pinLock';
import type { OfflineLock, PinUnlockReceipt } from './pinLock';

const SigninDialog = lazy(() =>
    import('components/Dialog/SigninDialog').then(({ SigninDialog }) => ({ default: SigninDialog })),
);

type PinFlow =
    | { stage: 'request'; action: PinOtpAction }
    | { stage: 'otp'; action: PinOtpAction; expires_at: number }
    | { stage: 'setup'; action: Exclude<PinOtpAction, 'REMOVE'>; verification: string; expires_at: number };

interface PinContextValue {
    enabled: boolean;
    locked: boolean;
    offlineLock: OfflineLock;
    selectOfflineLock: (value: OfflineLock) => void;
    lock: () => void;
    change: () => void;
    remove: () => void;
}

const PinContext = createContext<PinContextValue | null>(null);

export function usePinContext() {
    const value = useContext(PinContext);
    if (!value) throw new Error('usePinContext must be used within PinProvider');
    return value;
}

const lockedAtOf = (metadata: PinMetadata | PinRemoval) => ('updated_at' in metadata ? undefined : metadata.locked_at);

const sameMetadata = (a: PinMetadata, b: PinMetadata | PinRemoval) => a.locked_at === lockedAtOf(b);

export function PinProvider({
    children,
    onSignout,
    signoutDisabled,
}: {
    children: ReactNode;
    onSignout: () => void;
    signoutDisabled: boolean;
}) {
    const { user, authScreenOpen, updateUser } = useAuthContext();
    const employeeId = user!.id;
    const { employees, setEmployees } = useEmployeeContext();
    const presence = useEmployeePresence(employeeId);
    const ownEmployee = employees.find((employee) => employee.id === employeeId);
    const storage = useLocalStorage();
    const scoped = useScopedStorage();
    const [offlineLock, setOfflineLock] = useState(() =>
        readOfflineLock(scoped.get(ScopedKey.auth.offlineLock, DEFAULT_OFFLINE_LOCK)),
    );
    const selectOfflineLock = (value: OfflineLock) => {
        scoped.set(ScopedKey.auth.offlineLock, value);
        setOfflineLock(value);
    };
    const { enqueue } = useToastContext();
    const lockedAt = user?.locked_at;
    const [metadata, setMetadata] = useState<PinMetadata>({ locked_at: lockedAt });
    const metadataRef = useRef(metadata);
    const latestChange = useRef(lockedAt);
    const metadataRevision = useRef(0);
    const mounted = useRef(false);
    const busyRef = useRef(false);
    const activity = ownEmployee?.activity ?? user?.activity;
    const currentPresence = ownEmployee ? presence : getEmployeePresence(activity, Date.now());
    const offline = currentPresence === 'offline';
    const autoLockEligible = offlineLock === 'idle' ? currentPresence !== 'online' : offline;
    const [receipt, setReceipt] = useState<PinUnlockReceipt | null>(() =>
        readPinReceipt(storage.get(LocalKey.auth.pinUnlock, '')),
    );
    const [flow, setFlow] = useState<PinFlow | null>(null);
    const [busy, setBusy] = useState(false);
    const [error, setError] = useState('');

    const offlineSince = useRef<number | null>(null);
    const autoLockEligibleNow = useRef(autoLockEligible);
    const dismissLockToast = useRef<(() => void) | null>(null);
    const [skipOfflineLock, setSkipOfflineLock] = useState(false);
    const hasReceipt = hasPinUnlock(metadata, employeeId, receipt, Date.now());
    const locked = Boolean(metadata.locked_at) && !hasReceipt;

    const clearReceipt = useCallback(() => {
        storage.remove(LocalKey.auth.pinUnlock);
        setReceipt(null);
    }, [storage]);

    const applyMetadata = useCallback(
        (next: PinMetadata | PinRemoval) => {
            const current = metadataRef.current;
            const nextLockedAt = lockedAtOf(next);
            const changedAt = 'updated_at' in next ? next.updated_at : nextLockedAt;
            if (
                latestChange.current &&
                changedAt &&
                (changedAt < latestChange.current ||
                    (changedAt === latestChange.current && nextLockedAt && !current.locked_at))
            )
                return false;
            if (changedAt) latestChange.current = changedAt;
            if (sameMetadata(current, next)) return true;
            metadataRevision.current++;
            clearReceipt();
            setFlow(null);
            const nextMetadata = { locked_at: nextLockedAt };
            metadataRef.current = nextMetadata;
            setMetadata(nextMetadata);
            updateUser(nextMetadata);
            return true;
        },
        [updateUser, clearReceipt],
    );

    useEffect(() => {
        applyMetadata({ locked_at: lockedAt });
    }, [applyMetadata, lockedAt]);

    useEffect(() => {
        mounted.current = true;
        const onStorage = (event: StorageEvent) => {
            if (event.key === null || event.key === `${STORAGE_KEY_PREFIX}:${LocalKey.auth.pinUnlock}`) {
                setReceipt(readPinReceipt(storage.get(LocalKey.auth.pinUnlock, '')));
            }
            if (
                event.key === null ||
                event.key === `${STORAGE_KEY_PREFIX}:${employeeId}:${ScopedKey.auth.offlineLock}`
            ) {
                setOfflineLock(readOfflineLock(scoped.get(ScopedKey.auth.offlineLock, DEFAULT_OFFLINE_LOCK)));
            }
        };
        window.addEventListener('storage', onStorage);
        return () => {
            mounted.current = false;
            window.removeEventListener('storage', onStorage);
        };
    }, [storage, scoped, employeeId]);

    useSocketEvents(
        {
            'employees:pin:modify': applyMetadata,
        },
        [applyMetadata],
    );

    useEffect(() => {
        autoLockEligibleNow.current = autoLockEligible;
        const dismissPendingLock = () => {
            const dismiss = dismissLockToast.current;
            dismissLockToast.current = null;
            dismiss?.();
        };
        if (!autoLockEligible) {
            offlineSince.current = null;
            dismissPendingLock();
            if (skipOfflineLock) setSkipOfflineLock(false);
            return;
        }

        const now = Date.now();
        offlineSince.current ??= getOfflineSince(activity, now);
        if (offlineLock === 'disabled' || !hasReceipt || skipOfflineLock) {
            dismissPendingLock();
            return;
        }

        const showLockToast = () => {
            if (dismissLockToast.current) return;
            const dismiss = enqueue({
                message: 'Lock screen will be enabled',
                undo: true,
                commitOnDismiss: true,
                onCommit: () => {
                    if (dismissLockToast.current !== dismiss) return;
                    dismissLockToast.current = null;
                    if (mounted.current && autoLockEligibleNow.current) clearReceipt();
                },
                onUndo: () => {
                    if (dismissLockToast.current !== dismiss) return;
                    dismissLockToast.current = null;
                    if (!mounted.current) return;
                    if (autoLockEligibleNow.current) setSkipOfflineLock(true);
                    void PinService.ping().catch(() => undefined);
                },
            });
            dismissLockToast.current = dismiss;
        };

        const remaining = offlineLock === 'idle' ? 0 : offlineSince.current + Number(offlineLock) * 60_000 - now;
        if (remaining <= 0) {
            showLockToast();
            return;
        }

        dismissPendingLock();
        const timer = setTimeout(showLockToast, remaining);
        return () => clearTimeout(timer);
    }, [activity, autoLockEligible, offlineLock, hasReceipt, skipOfflineLock, clearReceipt, enqueue]);

    const unlock = (next: PinMetadata, enteredAt = Date.now()) => {
        if (!applyMetadata(next)) throw new Error('Your PIN changed on another device. Enter the current PIN.');
        const nextLockedAt = next.locked_at;
        const nextReceipt = nextLockedAt
            ? {
                  employee_id: employeeId,
                  locked_at: nextLockedAt,
                  entered_at: enteredAt,
              }
            : null;
        if (nextReceipt) storage.set(LocalKey.auth.pinUnlock, JSON.stringify(nextReceipt));
        else storage.remove(LocalKey.auth.pinUnlock);
        setReceipt(nextReceipt);
        // A successful authenticated PIN operation is activity, even before its socket arrives.
        const activity = { status: 'ONLINE' as const, expires_at: Date.now() / 1000 + 300 };
        updateUser({ activity });
        setEmployees((current) =>
            current.map((employee) =>
                employee.id === employeeId
                    ? { ...employee, activity: latestEmployeeActivity(employee.activity, activity) }
                    : employee,
            ),
        );
        setFlow(null);
        setError('');
    };

    const perform = async (action: () => Promise<void>) => {
        if (busyRef.current) return false;
        busyRef.current = true;
        setBusy(true);
        setError('');
        try {
            await action();
            return true;
        } catch (cause) {
            if (mounted.current) {
                if ((cause as { expired?: boolean } | null)?.expired) setFlow(null);
                setError(failureMessage(cause, 'Please try again.'));
            }
            return false;
        } finally {
            busyRef.current = false;
            if (mounted.current) setBusy(false);
        }
    };

    const startOtp = (action: PinOtpAction) => {
        if (busyRef.current) return;
        const revision = metadataRevision.current;
        setFlow({ stage: 'request', action });
        void perform(async () => {
            try {
                const result = await PinService.requestOtp(action);
                if (mounted.current && metadataRevision.current === revision)
                    setFlow({ stage: 'otp', action, expires_at: result.expires_at });
            } catch (cause) {
                if (mounted.current && metadataRevision.current === revision) setFlow(null);
                throw cause;
            }
        });
    };

    const submit = async (code: string, confirmPin?: string) => {
        const currentFlow = flow;
        const revision = metadataRevision.current;
        return perform(async () => {
            if (currentFlow?.stage === 'otp') {
                const result = await PinService.verifyOtp(currentFlow.action, code);
                if (!mounted.current || metadataRevision.current !== revision) return;
                if (currentFlow.action === 'REMOVE') {
                    const message = await PinService.remove(result.verification);
                    if (!mounted.current) return;
                    if (metadataRevision.current !== revision && metadataRef.current.locked_at) {
                        setFlow(null);
                        throw new Error('Your PIN changed on another device. Enter the current PIN.');
                    }
                    unlock({});
                    if (message) enqueue({ message, immediate: true });
                } else
                    setFlow({
                        stage: 'setup',
                        action: currentFlow.action,
                        verification: result.verification,
                        expires_at: result.expires_at,
                    });
                return;
            }
            if (currentFlow?.stage === 'request') return;
            let next: PinMetadata;
            let message: string | undefined;
            if (currentFlow?.stage === 'setup') {
                if (Date.now() >= currentFlow.expires_at * 1000) {
                    setFlow(null);
                    throw new Error('Your OTP code has expired.');
                }
                if (confirmPin === undefined) throw new Error('Re-enter your PIN.');
                const result =
                    currentFlow.action === 'SETUP'
                        ? await PinService.setup(code, confirmPin, currentFlow.verification)
                        : await PinService.save(currentFlow.action, code, confirmPin, currentFlow.verification);
                next = result.metadata;
                if (currentFlow.action !== 'RESET') message = result.message;
            } else {
                next = await PinService.verify(code);
            }
            if (!mounted.current) return;
            if (metadataRevision.current !== revision && !sameMetadata(metadataRef.current, next)) {
                setFlow(null);
                throw new Error('Your PIN changed on another device. Enter the current PIN.');
            }
            unlock(next);
            if (message) enqueue({ message, immediate: true });
        });
    };

    const lock = () => {
        if (metadata.locked_at) {
            clearReceipt();
            setFlow(null);
            setError('');
        } else startOtp('SETUP');
    };
    const context = {
        enabled: Boolean(metadata.locked_at),
        locked,
        offlineLock,
        selectOfflineLock,
        lock,
        change: () => startOtp('CHANGE'),
        remove: () => startOtp('REMOVE'),
    };
    const mode =
        flow?.stage === 'otp'
            ? SigninMode.OTP_VERIFY
            : flow?.stage === 'setup'
              ? SigninMode.PIN_GENERATE
              : SigninMode.PIN_VERIFY;
    const requestPending = flow?.stage === 'request';
    const pinScreenOpen = locked || flow !== null;
    const back =
        flow && !busy
            ? () => {
                  setFlow(null);
                  setError('');
              }
            : undefined;
    const appBarVisible = !authScreenOpen && !locked;
    return (
        <PinContext.Provider value={context}>
            <MobileStatusBar appBarVisible={appBarVisible} />
            {appBarVisible && children}
            {!authScreenOpen && pinScreenOpen && (
                <Suspense fallback={null}>
                    <SigninDialog
                        key={mode}
                        isOpen
                        mode={mode}
                        showBranding={locked}
                        solidBackdrop={locked}
                        phone={user?.phone}
                        phoneCode={user?.phone_code}
                        pending={requestPending}
                        otpExpiresAt={flow?.stage === 'otp' ? flow.expires_at : undefined}
                        textData={{
                            serverMessage:
                                error ||
                                (mode === SigninMode.OTP_VERIFY
                                    ? 'Enter the code sent.'
                                    : requestPending
                                      ? 'Sending your code…'
                                      : ''),
                            error: Boolean(error),
                        }}
                        onVerify={submit}
                        onBack={back}
                        onExpire={() => {
                            setFlow(null);
                            setError('Your OTP code has expired.');
                        }}
                        onForgot={locked && !flow && metadata.locked_at ? () => startOtp('RESET') : undefined}
                        onSignout={locked && !flow ? onSignout : undefined}
                        signoutDisabled={signoutDisabled}
                    />
                </Suspense>
            )}
        </PinContext.Provider>
    );
}
