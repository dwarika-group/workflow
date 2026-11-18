import { useState } from 'react';
import dayjs from 'utils/dayjs';
import { useTimetableMenu, MODIFY_WITHDRAW_ACTIONS_MENU } from 'features/timetables/shared/series';
import type { LeaveItemRecordProps } from './LeaveItemRecord.types';

export function useLeaveItemRecordViewModel({
    canWrite,
    pendingAddIds,
    pendingWithdrawIds,
}: Pick<LeaveItemRecordProps, 'canWrite' | 'pendingAddIds' | 'pendingWithdrawIds'>) {
    const { menu, loadingId, openMenu, closeMenu, setAnchor, runModify } = useTimetableMenu();
    const [withdrawTarget, setWithdrawTarget] = useState<string | null>(null);
    const today = dayjs().format('YYYY-MM-DD');
    const isPast = (date: string) => date < today;

    const isPending = (id: string) => !!(pendingAddIds?.has(id) || pendingWithdrawIds?.has(id));

    const menuItems = !canWrite
        ? []
        : menu && isPending(menu.id)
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
        isPending,
        isPast,
        menuItems,
    };
}
