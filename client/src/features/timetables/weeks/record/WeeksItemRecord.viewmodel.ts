import { matchesSearch, searchKeywords } from 'utils/searchKeywords';
import { useTimetableMenu, MODIFY_ACTIONS_MENU } from 'features/timetables/shared/series';
import { DAYS } from './WeeksItemRecord.model';
import type { WeeksItemRecordProps } from './WeeksItemRecord.types';

export function useWeeksItemRecordViewModel({
    query,
    canWrite,
    pendingIds,
}: Pick<WeeksItemRecordProps, 'query' | 'canWrite' | 'pendingIds'>) {
    const { menu, openMenu, setAnchor, runModify } = useTimetableMenu();

    const menuItems = !canWrite
        ? []
        : menu && pendingIds?.has(menu.id)
          ? MODIFY_ACTIONS_MENU.map((m) => ({ ...m, disabled: true }))
          : MODIFY_ACTIONS_MENU;

    const keywords = searchKeywords(query);
    const visibleDays = DAYS.filter((d) => matchesSearch(keywords, d.label));

    return { menu, openMenu, setAnchor, runModify, menuItems, visibleDays };
}
