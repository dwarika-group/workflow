import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useDialog } from 'components/Dialog/useDialog';
import { useAuthContext } from 'providers/AuthProvider';
import { useEmployeeContext, type Employee } from 'providers/EmployeeProvider';
import { useToastContext } from 'providers/ToastProvider';
import { EmployeeService } from 'services/EmployeeService';
import { failureMessage, queueSignal } from 'services/apiClient';

interface PendingPreview {
    cancelled: boolean;
    promise: Promise<void>;
}

export function useAccountPreview() {
    const { user } = useAuthContext();
    const employeeId = user?.id;
    const { enqueue } = useToastContext();
    const { subscribeEmployeeUpdated } = useEmployeeContext();
    const accountDialog = useDialog<Employee>();
    const [loadingId, setLoadingId] = useState<string | null>(null);
    const pendingRef = useRef<PendingPreview | null>(null);

    useEffect(
        () => () => {
            if (pendingRef.current) pendingRef.current.cancelled = true;
            pendingRef.current = null;
        },
        [employeeId],
    );

    useEffect(
        () =>
            queueSignal.onSessionWipe(() => {
                if (pendingRef.current) pendingRef.current.cancelled = true;
                pendingRef.current = null;
                setLoadingId(null);
            }),
        [],
    );

    const openAccount = useCallback(
        (ready: Promise<void>): Promise<void> => {
            if (!employeeId) return Promise.resolve();
            if (pendingRef.current) return pendingRef.current.promise;

            setLoadingId(employeeId);
            const pending: PendingPreview = { cancelled: false, promise: Promise.resolve() };
            pendingRef.current = pending;
            const fetch = EmployeeService.getEmployee(employeeId).then(
                (full) => ({ success: true as const, employee: full }),
                (error: unknown) => ({ success: false as const, error }),
            );
            pending.promise = Promise.all([fetch, ready])
                .then(([result]) => {
                    if (pending.cancelled) return;
                    if (result.success) {
                        accountDialog.open(result.employee);
                    } else {
                        enqueue({ message: failureMessage(result.error, 'Failed to load account'), immediate: true });
                    }
                })
                .finally(() => {
                    if (pendingRef.current !== pending) return;
                    pendingRef.current = null;
                    setLoadingId(null);
                });
            return pending.promise;
        },
        [employeeId, enqueue, accountDialog],
    );

    const hasOpenAccount = useMemo(
        () => accountDialog.instances.some(({ isOpen, data }) => isOpen && data.id === employeeId),
        [accountDialog.instances, employeeId],
    );
    useEffect(() => {
        if (!hasOpenAccount || !employeeId) return;
        return subscribeEmployeeUpdated((updated) => {
            if (updated.id !== employeeId) return;
            void EmployeeService.getEmployee(employeeId)
                .then((full) => accountDialog.update((shown) => (shown.id === full.id ? full : shown)))
                .catch(() => undefined);
        });
    }, [hasOpenAccount, employeeId, subscribeEmployeeUpdated, accountDialog]);

    return {
        accountDialog,
        accountLoading: !!employeeId && loadingId === employeeId,
        openAccount,
    };
}
