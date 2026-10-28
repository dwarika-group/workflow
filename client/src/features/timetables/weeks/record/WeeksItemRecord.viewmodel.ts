import { useTimetableMenu, MODIFY_ACTIONS_MENU } from 'features/timetables/shared/series';
import { DAYS } from './WeeksItemRecord.model';
import type { WeeksItemRecordProps } from './WeeksItemRecord.types';

export function useWeeksItemRecordViewModel({
    query,
    canWrite,
    pendingIds,
}: Pick<WeeksItemRecordProps, 'query' | 'canWrite' | 'pendingIds'>) {
    const { menu, loadingId, openMenu, setAnchor, runModify } = useTimetableMenu();

    const menuItems = !canWrite
        ? []
        : menu && pendingIds?.has(menu.id)
          ? MODIFY_ACTIONS_MENU.map((m) => ({ ...m, disabled: true }))
          : MODIFY_ACTIONS_MENU.map((m) => (m.id === 'modify' && loadingId === menu?.id ? { ...m, loading: true } : m));

    const q = query.trim().toLowerCase();
    const visibleDays = q ? DAYS.filter((d) => d.label.toLowerCase().includes(q)) : DAYS;

    return { menu, openMenu, setAnchor, runModify, menuItems, visibleDays };
}
