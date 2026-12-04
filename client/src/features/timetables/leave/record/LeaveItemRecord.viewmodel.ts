import { useState } from 'react';
import dayjs from 'utils/dayjs';
import { useTimetableMenu } from 'features/timetables/shared/series';
import type { LeaveItemRecordProps } from './LeaveItemRecord.types';

export function useLeaveItemRecordViewModel({
    pendingAddIds,
    pendingWithdrawIds,
}: Pick<LeaveItemRecordProps, 'pendingAddIds' | 'pendingWithdrawIds'>) {
    const { menu, openMenu, closeMenu, setAnchor, runModify } = useTimetableMenu();
    const [withdrawTarget, setWithdrawTarget] = useState<string | null>(null);
    const today = dayjs().format('YYYY-MM-DD');
    const isPast = (date: string) => date < today;

    const isPending = (id: string) => !!(pendingAddIds?.has(id) || pendingWithdrawIds?.has(id));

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
    };
}
