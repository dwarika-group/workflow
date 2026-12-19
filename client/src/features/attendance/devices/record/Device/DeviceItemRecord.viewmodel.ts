import { useCallback } from 'react';
import { useDialog, useRowMenu } from 'components';
import type { AttendanceDevice } from 'features/attendance/shared/service/AttendanceService';
import { isTempDeviceId } from 'features/attendance/shared/service/AttendanceService';
import { DEVICE_MENU } from './DeviceItemRecord.model';

export function useDeviceItemRecordViewModel(
    items: AttendanceDevice[],
    onEdit: (id: string) => Promise<void>,
    onEmployees: (id: string) => Promise<void>,
    onRepair: (id: string) => Promise<void>,
    onDebug: (id: string) => Promise<void>,
    onRestore: (id: string) => Promise<void>,
    onRemove: (id: string) => Promise<void>,
    pendingIds?: Set<string>,
) {
    const { menu, setMenu, setAnchor } = useRowMenu();
    const previewDialog = useDialog<AttendanceDevice>();
    const previewDeviceOf = (snapshot: AttendanceDevice) => items.find((d) => d.id === snapshot.id) ?? snapshot;
    const handleMenuOpen = useCallback(
        (id: string, anchor: HTMLElement) => {
            if (!isTempDeviceId(id) && !pendingIds?.has(id)) setMenu({ id, anchor });
        },
        [setMenu, pendingIds],
    );

    const handleMenuClick = async (itemId: string) => {
        if (!menu) return;
        const { id } = menu;
        if (itemId === 'preview') {
            const device = items.find((item) => item.id === id);
            if (device) previewDialog.open(device);
            setMenu(null);
            return;
        }

        const actions: Record<string, ((id: string) => Promise<void>) | undefined> = {
            employees: onEmployees,
            edit: onEdit,
            repair: onRepair,
            debug: onDebug,
            restore: onRestore,
            remove: onRemove,
        };
        try {
            await actions[itemId]?.(id);
        } finally {
            setMenu((current) => (current === menu ? null : current));
        }
    };

    return {
        menu,
        setMenu,
        setAnchor,
        previewDialog,
        previewDeviceOf,
        menuItems: DEVICE_MENU,
        handleMenuClick,
        handleMenuOpen,
    };
}
