import { useState } from 'react';
import dayjs from 'utils/dayjs';
import { useTimetableMenu, MODIFY_WITHDRAW_ACTIONS_MENU } from 'features/timetables/shared/series';
import type { OfficeItemRecordProps } from './OfficeItemRecord.types';

export function useOfficeItemRecordViewModel({
    canWrite,
    pendingAddIds,
}: Pick<OfficeItemRecordProps, 'canWrite' | 'pendingAddIds'>) {
    const { menu, loadingId, openMenu, closeMenu, setAnchor, runModify } = useTimetableMenu(pendingAddIds);
    const [withdrawTarget, setWithdrawTarget] = useState<string | null>(null);
    const today = dayjs().format('YYYY-MM-DD');
    const isPast = (date: string) => date < today;

    const menuItems = !canWrite
        ? []
        : menu && pendingAddIds?.has(menu.id)
          ? MODIFY_WITHDRAW_ACTIONS_MENU.map((m) => ({ ...m, disabled: true }))
          : MODIFY_WITHDRAW_ACTIONS_MENU.map((m) =>
                m.id === 'modify' && loadingId === menu?.id ? { ...m, loading: true } : m,
            );

    return {
        menu,
        openMenu,
        closeMenu,
        setAnchor,
        runModify,
        withdrawTarget,
        setWithdrawTarget,
        isPast,
        menuItems,
    };
}
