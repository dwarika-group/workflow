import { useState, useMemo, useCallback } from 'react';
import EventBusyIcon from '@mui/icons-material/EventBusyTwoTone';
import EventRepeatIcon from '@mui/icons-material/EventRepeatTwoTone';
import ReplayIcon from '@mui/icons-material/ReplayTwoTone';
import SyncDisabledIcon from '@mui/icons-material/SyncDisabledTwoTone';
import { useRowMenu } from 'components';
import dayjs, { getDateDialogRange } from 'utils/dayjs';
import type {
    UnplannedTaskData,
    DelegatedTaskData,
    TaskItemData,
} from 'features/checklists/series/Main/ChecklistItem.types';
import type { MenuState, MenuActionPayload } from './ChecklistItemRecord.types';

export function useChecklistItemRecordViewModel(
    items: TaskItemData[],
    currentUserId: string,
    pendingAddIds: Set<string>,
) {
    const [pendingConfirm, setPendingConfirm] = useState<MenuActionPayload | null>(null);
    const { menu, setMenu, setAnchor, pendingRef } = useRowMenu<MenuState>(pendingAddIds);

    const menuItems = useMemo(() => {
        if (!menu) return [];
        const isPending = pendingAddIds.has(menu.id);
        const task = items.find((item) => item.id === menu.id);
        const pastTask = !!task && dayjs(task.planned_at).isBefore(dayjs(), 'day');
        const postponeDisabled =
            isPending || pastTask || !task || !dayjs(task.planned_at).isBefore(getDateDialogRange().maxDate, 'day');

        if (menu.kind === 'repeating') {
            return [
                {
                    id: 'discontinue',
                    label: 'Discontinue',
                    icon: SyncDisabledIcon,
                    color: 'error' as const,
                    disabled: isPending,
                },
            ];
        }
        if (menu.kind === 'delegated') {
            if (menu.isIntermediate) {
                return [{ id: 'revision', label: 'Revision', icon: ReplayIcon, disabled: isPending || pastTask }];
            }
            return [
                { id: 'postpone', label: 'Postpone', icon: EventRepeatIcon, disabled: postponeDisabled },
                {
                    id: 'withdraw',
                    label: 'Withdraw',
                    icon: EventBusyIcon,
                    color: 'error' as const,
                    disabled: isPending || pastTask,
                },
            ];
        }
        const base = [];
        if (menu.isSelfAssigned) {
            base.push({
                id: 'postpone',
                label: 'Postpone',
                icon: EventRepeatIcon,
                disabled: postponeDisabled,
            });
            base.push({
                id: 'withdraw',
                label: 'Withdraw',
                icon: EventBusyIcon,
                color: 'error' as const,
                disabled: isPending || pastTask,
            });
        }
        return base;
    }, [menu, pendingAddIds, items]);

    const handleMenuOpen = useCallback(
        (id: string, anchor: HTMLElement) => {
            const item = items.find((i) => i.id === id);
            if (!item) return;
            pendingRef.current = pendingAddIds.has(id);
            const isSelfAssigned =
                item.kind === 'unplanned' && (item as UnplannedTaskData).assigner_id === currentUserId;
            const isIntermediate =
                item.kind === 'delegated' &&
                (item as DelegatedTaskData).completed_at != null &&
                (item as DelegatedTaskData).verified_at == null;
            const repeatingId = item.kind === 'repeating' ? item.repeating_id : undefined;
            setMenu({ id, kind: item.kind, anchor, isSelfAssigned, isIntermediate, repeatingId });
        },
        [items, currentUserId, pendingAddIds, pendingRef, setMenu],
    );

    return { pendingConfirm, setPendingConfirm, menu, setMenu, setAnchor, menuItems, handleMenuOpen };
}
