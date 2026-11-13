import dayjs from 'utils/dayjs';
import { useTimetableMenu, MODIFY_ACTIONS_MENU } from 'features/timetables/shared/series';
import type { PublicItemRecordProps } from './PublicItemRecord.types';

export function usePublicItemRecordViewModel({
    canWrite,
    pendingIds,
}: Pick<PublicItemRecordProps, 'canWrite' | 'pendingIds'>) {
    const { menu, loadingId, openMenu, setAnchor, runModify } = useTimetableMenu();
    const today = dayjs().format('YYYY-MM-DD');
    const isPast = (date: string) => date < today;

    const menuItems = !canWrite
        ? []
        : menu && pendingIds?.has(menu.id)
          ? MODIFY_ACTIONS_MENU.map((m) => ({ ...m, disabled: true }))
          : MODIFY_ACTIONS_MENU.map((m) => (m.id === 'modify' && loadingId === menu?.id ? { ...m, loading: true } : m));

    return { menu, openMenu, setAnchor, runModify, menuItems, isPast };
}
