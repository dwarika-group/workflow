import dayjs from 'utils/dayjs';
import { useDialog } from 'components';
import { useTimetableMenu } from 'features/timetables/shared/series';
import type { LeaveItemRecordProps } from './LeaveItemRecord.types';

export function useLeaveItemRecordViewModel({
    pendingAddIds,
    pendingWithdrawIds,
}: Pick<LeaveItemRecordProps, 'pendingAddIds' | 'pendingWithdrawIds'>) {
    const { menu, openMenu, closeMenu, setAnchor, runModify } = useTimetableMenu();
    const withdrawConfirm = useDialog<string>();
    const today = dayjs().format('YYYY-MM-DD');
    const isPast = (date: string) => date < today;

    const isPending = (id: string) => !!(pendingAddIds?.has(id) || pendingWithdrawIds?.has(id));

    return {
        menu,
        openMenu,
        closeMenu,
        setAnchor,
        runModify,
        withdrawConfirm,
        isPending,
        isPast,
    };
}
