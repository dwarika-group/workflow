import { useToastContext } from 'providers/ToastProvider';
import { createContext, lazy, Suspense, useCallback, useContext, useEffect, useRef, useState } from 'react';
import type { ReactNode } from 'react';
import { useAuthContext } from 'providers/AuthProvider';
import { useEmployeeContext, useEmployeePresence } from 'providers/EmployeeProvider';
import { getEmployeePresence, latestEmployeeActivity } from 'providers/EmployeeProvider/employeePresence';
import { LocalKey, STORAGE_KEY_PREFIX, useLocalStorage } from 'hooks/useLocalStorage';
import { useSocketEvents } from 'hooks/useSocketEvents';
import { PinService } from 'services/PinService';
import type { PinMetadata, PinOtpAction } from 'services/PinService';
import { failureMessage } from 'services/apiClient';
import { SigninMode } from 'components/Dialog/SigninDialog/SigninDialog.model';
import { MobileStatusBar } from 'providers/LayoutProvider/MobileStatusBar';
import { hasPinUnlock, readPinReceipt } from './pinLock';
import type { PinUnlockReceipt } from './pinLock';

const SigninDialog = lazy(() =>
    import('components/Dialog/SigninDialog').then(({ SigninDialog }) => ({ default: SigninDialog })),
);

type PinFlow =
    | { stage: 'request'; action: PinOtpAction }
    | { stage: 'otp'; action: PinOtpAction; expires_at: number }
    | { stage: 'setup'; action: Exclude<PinOtpAction, 'remove'>; proof: string; expires_at: number };

interface PinContextValue {
    enabled: boolean;
    locked: boolean;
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

const sameMetadata = (a: PinMetadata | null, b: PinMetadata) =>
    a?.pin_enabled === b.pin_enabled && a.locked_at === b.locked_at;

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
    const { enqueue } = useToastContext();
    const pinEnabled = user?.pin_enabled;
    const lockedAt = user?.locked_at ?? null;
    const [metadata, setMetadata] = useState<PinMetadata | null>(() =>
        typeof pinEnabled === 'boolean' ? { pin_enabled: pinEnabled, locked_at: lockedAt } : null,
    );
    const metadataRef = useRef(metadata);
    const metadataRevision = useRef(0);
    const mounted = useRef(false);
    const busyRef = useRef(false);
    const offline = ownEmployee
        ? presence === 'offline'
        : getEmployeePresence(user?.activity, Date.now()) === 'offline';
    const [receipt, setReceipt] = useState<PinUnlockReceipt | null>(() =>
        offline ? null : readPinReceipt(storage.get(LocalKey.auth.pinUnlock, '')),
    );
    const [flow, setFlow] = useState<PinFlow | null>(null);
    const [busy, setBusy] = useState(false);
    const [error, setError] = useState('');

    const wasOffline = useRef(offline);
    const offlineNow = useRef(offline);
    const autoLockPending = useRef(false);
    const [skipOfflineLock, setSkipOfflineLock] = useState(false);
    const hasReceipt = metadata !== null && hasPinUnlock(metadata, employeeId, receipt, Date.now());
    const locked = metadata === null || (metadata.pin_enabled && !hasReceipt);

    const clearReceipt = useCallback(() => {
        storage.remove(LocalKey.auth.pinUnlock);
        setReceipt(null);
    }, [storage]);

    const applyMetadata = useCallback(
        (next: PinMetadata) => {
            const current = metadataRef.current;
            if (sameMetadata(current, next)) return true;
            if (current?.locked_at && (!next.locked_at || next.locked_at < current.locked_at)) {
                return false;
            }
            metadataRevision.current++;
            if (current) {
                clearReceipt();
                setFlow(null);
            }
            metadataRef.current = next;
            setMetadata(next);
            updateUser(next);
            return true;
        },
        [updateUser, clearReceipt],
    );

    useEffect(() => {
        if (typeof pinEnabled === 'boolean') applyMetadata({ pin_enabled: pinEnabled, locked_at: lockedAt });
    }, [applyMetadata, pinEnabled, lockedAt]);

    useEffect(() => {
        mounted.current = true;
        const onStorage = (event: StorageEvent) => {
            if (event.key === null || event.key === `${STORAGE_KEY_PREFIX}:${LocalKey.auth.pinUnlock}`) {
                setReceipt(readPinReceipt(storage.get(LocalKey.auth.pinUnlock, '')));
            }
        };
        window.addEventListener('storage', onStorage);
        return () => {
            mounted.current = false;
            window.removeEventListener('storage', onStorage);
        };
    }, [storage]);

    useSocketEvents(
        {
            'employees:pin:modify': applyMetadata,
        },
        [applyMetadata],
    );

    useEffect(() => {
        offlineNow.current = offline;
        const justWentOffline = offline && !wasOffline.current;
        wasOffline.current = offline;
        if (!offline) {
            if (skipOfflineLock) setSkipOfflineLock(false);
            return;
        }
        if (!metadata?.pin_enabled || skipOfflineLock || autoLockPending.current) return;
        if (!receipt) {
            if (!justWentOffline) storage.remove(LocalKey.auth.pinUnlock);
            return;
        }
        if (!justWentOffline) {
            clearReceipt();
            return;
        }
        autoLockPending.current = true;
        enqueue({
            message: 'Lock screen will be activated',
            undo: true,
            undoLabel: 'Cancel',
            commitOnDismiss: true,
            onCommit: () => {
                autoLockPending.current = false;
                if (mounted.current && offlineNow.current) clearReceipt();
            },
            onUndo: () => {
                autoLockPending.current = false;
                if (mounted.current && offlineNow.current) setSkipOfflineLock(true);
            },
        });
    }, [metadata?.pin_enabled, offline, receipt, skipOfflineLock, clearReceipt, enqueue, storage]);

    const unlock = (next: PinMetadata, enteredAt = Date.now()) => {
        if (!applyMetadata(next)) throw new Error('Your PIN changed on another device. Enter the current PIN.');
        const nextReceipt =
            next.pin_enabled && next.locked_at
                ? {
                      employee_id: employeeId,
                      locked_at: next.locked_at,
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
        if (metadataRef.current === null) return false;
        const currentFlow = flow;
        const revision = metadataRevision.current;
        return perform(async () => {
            if (currentFlow?.stage === 'otp') {
                const result = await PinService.verifyOtp(currentFlow.action, code);
                if (!mounted.current || metadataRevision.current !== revision) return;
                if (currentFlow.action === 'remove') {
                    const next = await PinService.remove(result.proof);
                    if (!mounted.current) return;
                    if (metadataRevision.current !== revision && !sameMetadata(metadataRef.current, next)) {
                        setFlow(null);
                        throw new Error('Your PIN changed on another device. Enter the current PIN.');
                    }
                    unlock(next);
                } else
                    setFlow({
                        stage: 'setup',
                        action: currentFlow.action,
                        proof: result.proof,
                        expires_at: result.expires_at,
                    });
                return;
            }
            if (currentFlow?.stage === 'request') return;
            let next: PinMetadata;
            if (currentFlow?.stage === 'setup') {
                if (Date.now() >= currentFlow.expires_at * 1000) {
                    setFlow(null);
                    throw new Error('Your OTP code has expired.');
                }
                if (confirmPin === undefined) throw new Error('Re-enter your PIN.');
                next =
                    currentFlow.action === 'setup'
                        ? await PinService.setup(code, confirmPin, currentFlow.proof)
                        : await PinService.save(currentFlow.action, code, confirmPin, currentFlow.proof);
            } else {
                next = await PinService.verify(code);
            }
            if (!mounted.current) return;
            if (metadataRevision.current !== revision && !sameMetadata(metadataRef.current, next)) {
                setFlow(null);
                throw new Error('Your PIN changed on another device. Enter the current PIN.');
            }
            unlock(next);
        });
    };

    const lock = () => {
        if (metadata?.pin_enabled) {
            clearReceipt();
            setFlow(null);
            setError('');
        } else startOtp('setup');
    };
    const context = {
        enabled: metadata?.pin_enabled ?? false,
        locked,
        lock,
        change: () => startOtp('change'),
        remove: () => startOtp('remove'),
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
                        pending={requestPending || (metadata === null && !error)}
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
                        onForgot={locked && !flow && metadata?.pin_enabled ? () => startOtp('reset') : undefined}
                        onSignout={locked && !flow ? onSignout : undefined}
                        signoutDisabled={signoutDisabled}
                    />
                </Suspense>
            )}
        </PinContext.Provider>
    );
}
