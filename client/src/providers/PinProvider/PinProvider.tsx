import { useToastContext } from 'providers/ToastProvider';
import { createContext, lazy, Suspense, useCallback, useContext, useEffect, useRef, useState } from 'react';
import type { ReactNode } from 'react';
import { useAuthContext } from 'providers/AuthProvider';
import { useEmployeeContext } from 'providers/EmployeeProvider';
import { latestActivity } from 'utils/presence';
import { useLocalStorage } from 'hooks/useLocalStorage';
import { useSocketEvents } from 'hooks/useSocketEvents';
import { PinService } from 'services/PinService';
import type { PinMetadata, PinPurpose, PinRemoval } from 'services/PinService';
import { apiInterceptor, failureMessage } from 'services/apiClient';
import { SigninMode } from 'components/Dialog/SigninDialog/SigninDialog.model';
import { MobileStatusBar } from 'providers/LayoutProvider/MobileStatusBar';
import { isAccountStorageKey, isFlushed, readAccount, writeAccount } from 'providers/AuthProvider/authAccount';
import { hasPinUnlock, readAutoLock, readPinReceipt } from './pinLock';
import type { AutoLock, PinUnlockReceipt } from './pinLock';
import { useDeviceActivity } from './useDeviceActivity';
import { TAB_SYNC_HALT, TabSyncOrder, useTabSync } from 'services/tabSync';

const SigninDialog = lazy(() =>
    import('components/Dialog/SigninDialog').then(({ SigninDialog }) => ({ default: SigninDialog })),
);

type PinFlow =
    | { stage: 'request'; action: PinPurpose }
    | { stage: 'otp'; action: PinPurpose; expires_at: number }
    | { stage: 'setup'; action: Exclude<PinPurpose, 'REMOVE'>; verification: string; expires_at: number };

interface PinContextValue {
    enabled: boolean;
    locked: boolean;
    autoLock: AutoLock;
    selectAutoLock: (value: AutoLock) => void;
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
    const { setEmployees } = useEmployeeContext();
    const storage = useLocalStorage();
    const [autoLock, setAutoLock] = useState(() => readAutoLock(readAccount(storage)));
    const selectAutoLock = (value: AutoLock) => {
        setAutoLock(readAutoLock(writeAccount(storage, { auto_lock_mode: value.mode, auto_lock_ttl: value.ttl })));
    };
    const { enqueue } = useToastContext();
    const lockedAt = user?.locked_at;
    const [metadata, setMetadata] = useState<PinMetadata>({ locked_at: lockedAt });
    const metadataRef = useRef(metadata);
    const latestChange = useRef(lockedAt);
    const metadataRevision = useRef(0);
    const mounted = useRef(false);
    const busyRef = useRef(false);
    const [receipt, setReceipt] = useState<PinUnlockReceipt | null>(() => readPinReceipt(readAccount(storage)));
    const [flow, setFlow] = useState<PinFlow | null>(null);
    const [busy, setBusy] = useState(false);
    const [error, setError] = useState('');

    const hasReceipt = hasPinUnlock(metadata, employeeId, receipt, Date.now());
    const locked = Boolean(metadata.locked_at) && !hasReceipt;

    const clearReceipt = useCallback(() => {
        writeAccount(storage, { locked_at: null, entered_at: null });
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
            const saved = readPinReceipt(readAccount(storage));
            if (saved && nextLockedAt && saved.locked_at === Date.parse(nextLockedAt)) setReceipt(saved);
            else clearReceipt();
            setFlow(null);
            const nextMetadata = { locked_at: nextLockedAt };
            metadataRef.current = nextMetadata;
            setMetadata(nextMetadata);
            updateUser(nextMetadata);
            return true;
        },
        [updateUser, clearReceipt, storage],
    );

    useEffect(() => {
        applyMetadata({ locked_at: lockedAt });
    }, [applyMetadata, lockedAt]);

    useEffect(() => {
        mounted.current = true;
        return () => {
            mounted.current = false;
        };
    }, []);

    useTabSync(TabSyncOrder.pin, isAccountStorageKey, (reason) => {
        if (reason === 'hide') return;
        if (isFlushed(storage)) return TAB_SYNC_HALT;
        const account = readAccount(storage);
        const next = readPinReceipt(account);
        setReceipt((current) =>
            current?.employee_id === next?.employee_id &&
            current?.locked_at === next?.locked_at &&
            current?.entered_at === next?.entered_at
                ? current
                : next,
        );
        setAutoLock(readAutoLock(account));
        const current = metadataRef.current.locked_at;
        const currentLockedAt = current ? Date.parse(current) : null;
        const stale = next ? next.locked_at !== currentLockedAt : reason === 'wake' && currentLockedAt !== null;
        if (stale) apiInterceptor.triggerRefresh();
    });

    useSocketEvents(
        {
            'employees:pin:modify': applyMetadata,
        },
        [applyMetadata],
    );

    useDeviceActivity({
        employeeId,
        active: !authScreenOpen && !locked,
        unlockedAt: hasReceipt ? receipt?.entered_at : undefined,
        preference: autoLock,
        storage,
        enqueue,
        lock: clearReceipt,
    });

    const unlock = (next: PinMetadata, enteredAt = Date.now()) => {
        if (!applyMetadata(next)) throw new Error('Your PIN changed on another device. Enter the current PIN.');
        const nextLockedAt = next.locked_at;
        const nextReceipt = nextLockedAt
            ? {
                  employee_id: employeeId,
                  locked_at: Date.parse(nextLockedAt),
                  entered_at: enteredAt,
              }
            : null;
        writeAccount(
            storage,
            nextReceipt
                ? { id: employeeId, locked_at: nextReceipt.locked_at, entered_at: nextReceipt.entered_at }
                : { locked_at: null, entered_at: null },
        );
        setReceipt(nextReceipt);
        // A successful authenticated PIN operation is activity, even before its socket arrives.
        const activity = { status: 'ONLINE' as const, active_at: Date.now() / 1000, connected: true, at: 0 };
        updateUser({ activity });
        setEmployees((current) =>
            current.map((employee) =>
                employee.id === employeeId
                    ? { ...employee, activity: latestActivity(employee.activity, activity) }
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

    const startOtp = (action: PinPurpose) => {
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
                    await PinService.remove(result.verification);
                    if (!mounted.current) return;
                    if (metadataRevision.current !== revision && metadataRef.current.locked_at) {
                        setFlow(null);
                        throw new Error('Your PIN changed on another device. Enter the current PIN.');
                    }
                    unlock({});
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
                const result = await PinService.reset(code, confirmPin, currentFlow.verification);
                next = result.metadata;
                if (currentFlow.action === 'CHANGE') message = result.message;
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
        autoLock,
        selectAutoLock,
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
                        onForgot={locked && !flow && metadata.locked_at ? () => startOtp('FORGOT') : undefined}
                        onSignout={locked && !flow ? onSignout : undefined}
                        signoutDisabled={signoutDisabled}
                    />
                </Suspense>
            )}
        </PinContext.Provider>
    );
}
