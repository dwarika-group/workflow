import { useCallback, useMemo, useState } from 'react';
import { useRowMenu } from 'components';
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
    const [previewSnapshot, setPreviewTarget] = useState<AttendanceDevice | null>(null);
    const previewTarget = useMemo(
        () => (previewSnapshot ? (items.find((d) => d.id === previewSnapshot.id) ?? previewSnapshot) : null),
        [previewSnapshot, items],
    );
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
            setPreviewTarget(items.find((device) => device.id === id) ?? null);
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
        previewTarget,
        setPreviewTarget,
        menuItems: DEVICE_MENU,
        handleMenuClick,
        handleMenuOpen,
    };
}
