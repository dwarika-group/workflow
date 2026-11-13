import { useCallback, useMemo, useState } from 'react';
import { useRowMenu } from 'components';
import type { AttendanceDevice } from 'features/attendance/shared/service/AttendanceService';
import { isTempDeviceId } from 'features/attendance/shared/service/AttendanceService';
import { DEVICE_MENU, MIN_PREVIEW_DELAY_MS } from './DeviceItemRecord.model';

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
    const [loadingActionId, setLoadingActionId] = useState<string | null>(null);

    const menuItems = menu
        ? DEVICE_MENU.map((item) => (item.id === loadingActionId ? { ...item, loading: true } : item))
        : DEVICE_MENU;

    const handleMenuOpen = useCallback(
        (id: string, anchor: HTMLElement) => {
            if (!isTempDeviceId(id) && !pendingIds?.has(id)) setMenu({ id, anchor });
        },
        [setMenu, pendingIds],
    );

    const runAction = (actionId: string, task: () => Promise<void>) => {
        setLoadingActionId(actionId);
        task().finally(() => {
            setMenu(null);
            setLoadingActionId(null);
        });
    };

    const handleMenuClick = (itemId: string) => {
        if (!menu) return;
        const id = menu.id;
        if (itemId === 'preview') {
            runAction(
                'preview',
                () =>
                    new Promise<void>((resolve) => {
                        const target = items.find((d) => d.id === id) ?? null;
                        setTimeout(() => {
                            setPreviewTarget(target);
                            resolve();
                        }, MIN_PREVIEW_DELAY_MS);
                    }),
            );
            return;
        }
        if (itemId === 'employees') {
            runAction('employees', () => onEmployees(id));
            return;
        }
        if (itemId === 'edit') {
            runAction('edit', () => onEdit(id));
            return;
        }
        if (itemId === 'repair') {
            runAction('repair', () => onRepair(id));
            return;
        }
        if (itemId === 'debug') {
            runAction('debug', () => onDebug(id));
            return;
        }
        if (itemId === 'restore') {
            runAction('restore', () => onRestore(id));
            return;
        }
        if (itemId === 'remove') {
            runAction('remove', () => onRemove(id));
            return;
        }
    };

    return { menu, setMenu, setAnchor, previewTarget, setPreviewTarget, menuItems, handleMenuClick, handleMenuOpen };
}
