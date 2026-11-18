import { createContext, lazy, Suspense, useCallback, useContext, useEffect, useRef, useState } from 'react';
import type { ReactNode } from 'react';
import { Box } from '@mui/material';
import { useAuthContext } from 'providers/AuthProvider';
import { useEmployeeContext, useEmployeePresence } from 'providers/EmployeeProvider';
import { getEmployeePresence, latestEmployeeActivity } from 'providers/EmployeeProvider/employeePresence';
import { LocalKey, STORAGE_KEY_PREFIX, useLocalStorage } from 'hooks/useLocalStorage';
import { useSocketEvents } from 'hooks/useSocketEvents';
import { PinService } from 'services/PinService';
import type { PinMetadata, PinOtpAction } from 'services/PinService';
import { failureMessage } from 'services/apiClient';
import type { PinFlow } from 'components/Dialog/PinDialog/PinDialog';
import { hasPinUnlock, readPinReceipt } from './pinLock';
import type { PinUnlockReceipt } from './pinLock';

const PinDialog = lazy(() => import('components/Dialog/PinDialog/PinDialog'));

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
    a?.pin_enabled === b.pin_enabled && a.pin_updated_at === b.pin_updated_at;

export function PinProvider({
    children,
    onLogout,
    logoutDisabled,
}: {
    children: ReactNode;
    onLogout: () => void;
    logoutDisabled: boolean;
}) {
    const { user, updateUser } = useAuthContext();
    const employeeId = user!.id;
    const { employees, setEmployees } = useEmployeeContext();
    const presence = useEmployeePresence(employeeId);
    const ownEmployee = employees.find((employee) => employee.id === employeeId);
    const storage = useLocalStorage();
    const [metadata, setMetadata] = useState<PinMetadata | null>(() =>
        typeof user?.pin_enabled === 'boolean'
            ? { pin_enabled: user.pin_enabled, pin_updated_at: user.pin_updated_at ?? null }
            : null,
    );
    const metadataRef = useRef(metadata);
    const metadataRevision = useRef(0);
    const mounted = useRef(false);
    const busyRef = useRef(false);
    const [receipt, setReceipt] = useState<PinUnlockReceipt | null>(() =>
        readPinReceipt(storage.get(LocalKey.auth.pinUnlock, '')),
    );
    const [flow, setFlow] = useState<PinFlow | null>(null);
    const [busy, setBusy] = useState(false);
    const [error, setError] = useState('');

    const offline = ownEmployee
        ? presence === 'offline'
        : getEmployeePresence(user?.activity, Date.now()) === 'offline';
    const locked =
        metadata === null ||
        (metadata.pin_enabled && (!hasPinUnlock(metadata, employeeId, receipt, Date.now()) || offline));

    const clearReceipt = useCallback(() => {
        storage.remove(LocalKey.auth.pinUnlock);
        setReceipt(null);
    }, [storage]);

    const applyMetadata = useCallback(
        (next: PinMetadata) => {
            if (!sameMetadata(metadataRef.current, next)) {
                metadataRevision.current++;
                if (metadataRef.current !== null) {
                    clearReceipt();
                    setFlow(null);
                }
            }
            metadataRef.current = next;
            setMetadata(next);
            updateUser(next);
        },
        [updateUser, clearReceipt],
    );

    const refreshMetadata = useCallback(async () => {
        const revision = metadataRevision.current;
        try {
            const next = await PinService.status();
            if (!mounted.current || revision !== metadataRevision.current) return;
            applyMetadata(next);
            setError('');
        } catch (cause) {
            if (mounted.current) setError(failureMessage(cause, 'Could not check account locking.'));
        }
    }, [applyMetadata]);

    useEffect(() => {
        mounted.current = true;
        void refreshMetadata();
        const onFocus = () => {
            void refreshMetadata();
        };
        window.addEventListener('focus', onFocus);
        const onStorage = (event: StorageEvent) => {
            if (event.key === null || event.key === `${STORAGE_KEY_PREFIX}:${LocalKey.auth.pinUnlock}`) {
                setReceipt(readPinReceipt(storage.get(LocalKey.auth.pinUnlock, '')));
            }
        };
        window.addEventListener('storage', onStorage);
        return () => {
            mounted.current = false;
            window.removeEventListener('focus', onFocus);
            window.removeEventListener('storage', onStorage);
        };
    }, [refreshMetadata, storage]);

    useSocketEvents(
        {
            'employees:pin:modify': (next) => {
                if (!sameMetadata(metadataRef.current, next)) {
                    clearReceipt();
                    setFlow(null);
                }
                applyMetadata(next);
            },
            'app:socket:reconnected': () => {
                void refreshMetadata();
            },
        },
        [applyMetadata, clearReceipt, refreshMetadata],
    );

    // Latch a gray-status lock; activity from another device must not unlock this screen.
    useEffect(() => {
        if (metadata?.pin_enabled && offline && receipt) clearReceipt();
    }, [metadata?.pin_enabled, offline, receipt, clearReceipt]);

    const unlock = (next: PinMetadata, enteredAt = Date.now()) => {
        applyMetadata(next);
        const nextReceipt =
            next.pin_enabled && next.pin_updated_at
                ? {
                      employee_id: employeeId,
                      pin_updated_at: next.pin_updated_at,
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
        if (busyRef.current) return;
        busyRef.current = true;
        setBusy(true);
        setError('');
        try {
            await action();
        } catch (cause) {
            if (mounted.current) setError(failureMessage(cause, 'Please try again.'));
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
                if (mounted.current && metadataRevision.current === revision)
                    setFlow({ stage: 'otp', action, expires_at: 0 });
                throw cause;
            }
        });
    };

    const submit = async (code: string) => {
        const currentFlow: PinFlow = flow ?? { stage: 'unlock' };
        const revision = metadataRevision.current;
        await perform(async () => {
            if (currentFlow.stage === 'otp' && currentFlow.action) {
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
            const next =
                currentFlow.stage === 'setup'
                    ? currentFlow.action && currentFlow.proof
                        ? await PinService.save(currentFlow.action as 'change' | 'reset', code, currentFlow.proof)
                        : await PinService.setup(code)
                    : await PinService.verify(code);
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
        } else setFlow({ stage: 'setup' });
        setError('');
    };
    const context = {
        enabled: metadata?.pin_enabled ?? false,
        locked,
        lock,
        change: () => startOtp('change'),
        remove: () => startOtp('remove'),
    };
    const visibleFlow = flow ?? (locked ? { stage: metadata ? ('unlock' as const) : ('loading' as const) } : null);

    return (
        <PinContext.Provider value={context}>
            <Box
                inert={locked || undefined}
                aria-hidden={locked || undefined}
                sx={{ visibility: locked ? 'hidden' : 'visible' }}
            >
                {children}
            </Box>
            {visibleFlow && (
                <Suspense fallback={null}>
                    <PinDialog
                        key={`${visibleFlow.stage}:${visibleFlow.action || ''}:${visibleFlow.expires_at || ''}`}
                        flow={visibleFlow}
                        locked={locked}
                        busy={busy}
                        error={error}
                        onSubmit={submit}
                        onForgot={() => startOtp('reset')}
                        onResend={() => (visibleFlow.action ? startOtp(visibleFlow.action) : void refreshMetadata())}
                        onCancel={() => {
                            setFlow(null);
                            setError('');
                        }}
                        onLogout={onLogout}
                        logoutDisabled={logoutDisabled}
                    />
                </Suspense>
            )}
        </PinContext.Provider>
    );
}
