import { useTimetableMenu, MODIFY_ACTIONS_MENU } from 'features/timetables/shared/series';
import { orderVisibleWeekDays } from './WeeksItemRecord.model';
import type { WeeksItemRecordProps } from './WeeksItemRecord.types';

export function useWeeksItemRecordViewModel({
    query,
    descending,
    schedule,
    canWrite,
    pendingIds,
}: Pick<WeeksItemRecordProps, 'query' | 'descending' | 'schedule' | 'canWrite' | 'pendingIds'>) {
    const { menu, openMenu, setAnchor, runModify } = useTimetableMenu();

    const menuItems = !canWrite
        ? []
        : menu && pendingIds?.has(menu.id)
          ? MODIFY_ACTIONS_MENU.map((m) => ({ ...m, disabled: true }))
          : MODIFY_ACTIONS_MENU;

    const visibleDays = orderVisibleWeekDays(schedule, query, descending);

    return { menu, openMenu, setAnchor, runModify, menuItems, visibleDays };
}
