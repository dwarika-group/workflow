import { useState, useMemo, useCallback } from 'react';
import EventBusyIcon from '@mui/icons-material/EventBusyTwoTone';
import EventRepeatIcon from '@mui/icons-material/EventRepeatTwoTone';
import NotesIcon from '@mui/icons-material/NotesTwoTone';
import ReplayIcon from '@mui/icons-material/ReplayTwoTone';
import SyncDisabledIcon from '@mui/icons-material/SyncDisabledTwoTone';
import { useRowMenu } from 'components';
import type { OptionMenuItem } from 'components';
import { canPostponeTask, isPastChecklistTask } from 'features/checklists/utility/functions';
import type { TaskItemData } from 'features/checklists/series/Main/ChecklistItem.types';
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
        if (!task) return [];

        const actions: OptionMenuItem[] = [{ id: 'remarks', label: 'Remarks', icon: NotesIcon, disabled: isPending }];
        if (task.kind === 'unplanned' && task.assigner_id !== currentUserId) return actions;

        if (task.kind === 'delegated' && task.completed_at != null && task.verified_at == null) {
            return [
                ...actions,
                {
                    id: 'revision',
                    label: 'Revision',
                    icon: ReplayIcon,
                    disabled: isPending || isPastChecklistTask(task.planned_at),
                },
            ];
        }
        if (task.completed_at == null && task.verified_at == null) {
            actions.push(
                {
                    id: 'postpone',
                    label: 'Postpone',
                    icon: EventRepeatIcon,
                    disabled: isPending || !canPostponeTask(task.planned_at),
                },
                { id: 'withdraw', label: 'Withdraw', icon: EventBusyIcon, color: 'error', disabled: isPending },
            );
        }
        if (task.kind === 'repeating') {
            actions.push({
                id: 'discontinue',
                label: 'Discontinue',
                icon: SyncDisabledIcon,
                color: 'error',
                disabled: isPending || !task.repeating_id || task.repeating_id.startsWith('temp_'),
            });
        }
        return actions;
    }, [menu, pendingAddIds, items, currentUserId]);

    const handleMenuOpen = useCallback(
        (id: string, anchor: HTMLElement) => {
            const item = items.find((i) => i.id === id);
            if (!item) return;
            pendingRef.current = pendingAddIds.has(id);
            const repeatingId = item.kind === 'repeating' ? item.repeating_id : undefined;
            setMenu({ id, anchor, repeatingId });
        },
        [items, pendingAddIds, pendingRef, setMenu],
    );

    return { pendingConfirm, setPendingConfirm, menu, setMenu, setAnchor, menuItems, handleMenuOpen };
}
