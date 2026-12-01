import { useState, useMemo } from 'react';
import { useRowMenu } from 'components';
import type { OptionMenuItem } from 'components';
import { useModuleMode } from 'providers/AuthProvider';
import type { Employee } from 'providers/EmployeeProvider';
import { ACTIVE_MENU, DELETED_MENU, READ_MENU } from './EmployeeItemRecord.model';

export function useEmployeeItemRecordViewModel(
    items: Employee[],
    is_deleted: boolean | undefined,
    canWrite: boolean,
    canReadPerformance: boolean,
    canWritePerformance: boolean,
    canReadAttendance: boolean,
    canWriteAttendance: boolean,
    authEmployeeId: string | undefined,
    pendingAddIds: Set<string> | undefined,
    pendingUpdateIds: Set<string> | undefined,
    pendingDeactivateIds: Set<string> | undefined,
    pendingReactivateIds: Set<string> | undefined,
) {
    const pendingMenuIds = useMemo(
        () => new Set([...(pendingAddIds ?? []), ...(pendingUpdateIds ?? [])]),
        [pendingAddIds, pendingUpdateIds],
    );
    const { menu, setMenu, openMenu, setAnchor } = useRowMenu(pendingMenuIds);
    const [deleteTarget, setDeleteTarget] = useState<string | null>(null);
    const [restoreTarget, setRestoreTarget] = useState<string | null>(null);
    const [loadingItem, setLoadingItem] = useState<{ id: string; action: 'view' | 'edit' } | null>(null);

    const { writeLocked } = useModuleMode('EMPLOYEES');
    const performanceLocked = useModuleMode('PERFORMANCE').writeLocked;
    const attendanceLocked = useModuleMode('ATTENDANCE').writeLocked;

    const availableMenuItems = useMemo<OptionMenuItem[]>(() => {
        if (is_deleted) {
            if (!canWrite) return [];
            return DELETED_MENU.map((m) =>
                m.id === 'restore' && menu && pendingDeactivateIds?.has(menu.id) ? { ...m, disabled: true } : m,
            );
        }
        const is_owner = menu ? (items.find((e) => e.id === menu.id)?.is_owner ?? false) : false;
        let base = canWrite ? ACTIVE_MENU : READ_MENU;
        if (is_owner) base = base.filter((m) => m.id !== 'delete');
        if (!canWritePerformance) {
            if (canReadPerformance) {
                base = base.filter((m) => m.id !== 'PERFORMANCE' || menu?.id === authEmployeeId);
            } else {
                base = base.filter((m) => m.id !== 'PERFORMANCE');
            }
        }
        if (!canWriteAttendance) {
            if (canReadAttendance) {
                base = base.filter((m) => m.id !== 'ATTENDANCE' || menu?.id === authEmployeeId);
            } else {
                base = base.filter((m) => m.id !== 'ATTENDANCE');
            }
        }
        const fetchingThis = loadingItem?.id === menu?.id;
        const isReactivating = !!(menu && pendingReactivateIds?.has(menu.id));
        const hasPending =
            !!(menu && (pendingAddIds?.has(menu.id) || pendingUpdateIds?.has(menu.id))) || isReactivating;
        if (fetchingThis) {
            return base.map((m) => {
                const isLoadingItem =
                    (m.id === 'view' && loadingItem?.action === 'view') ||
                    (m.id === 'edit' && loadingItem?.action === 'edit');
                const isPendingDisabled = isReactivating || (hasPending && (m.id === 'delete' || m.id === 'edit'));
                return { ...m, loading: isLoadingItem, disabled: isLoadingItem || isPendingDisabled };
            });
        }
        if (hasPending)
            return base.map((m) =>
                isReactivating || m.id === 'delete' || m.id === 'edit' ? { ...m, disabled: true } : m,
            );
        return base;
    }, [
        is_deleted,
        canWrite,
        canReadPerformance,
        canWritePerformance,
        canReadAttendance,
        canWriteAttendance,
        authEmployeeId,
        menu,
        items,
        pendingAddIds,
        pendingUpdateIds,
        pendingDeactivateIds,
        pendingReactivateIds,
        loadingItem,
    ]);

    const menuItems = useMemo(() => {
        const otherEmployee = menu?.id !== authEmployeeId;
        const isLocked = (id: string) =>
            (writeLocked && (id === 'edit' || id === 'delete' || id === 'restore')) ||
            (otherEmployee && performanceLocked && id === 'PERFORMANCE') ||
            (otherEmployee && attendanceLocked && id === 'ATTENDANCE');
        return availableMenuItems.map((m) => ({
            ...m,
            disabled: m.disabled || isLocked(m.id),
            fetchOnClick: m.id === 'view' || m.id === 'edit',
        }));
    }, [availableMenuItems, menu?.id, authEmployeeId, writeLocked, performanceLocked, attendanceLocked]);

    const menuOpen = !!menu && items.some((e) => e.id === menu.id) && menu.anchor.isConnected;

    return {
        menu,
        setMenu,
        setAnchor,
        deleteTarget,
        setDeleteTarget,
        restoreTarget,
        setRestoreTarget,
        loadingItem,
        setLoadingItem,
        menuItems,
        menuOpen,
        handleMenuOpen: openMenu,
    };
}
