import { OptionMenu } from 'components';
import { EmployeeTimetableItem } from 'features/timetables/shared/series/EmployeeTimetableItem';
import { TimetableGrid, WithdrawConfirmDialog } from 'features/timetables/shared/series';
import type { LeaveItemRecordProps } from './LeaveItemRecord.types';
import { useLeaveItemRecordViewModel } from './LeaveItemRecord.viewmodel';

export function LeaveItemRecord(props: LeaveItemRecordProps) {
    const { items, canWrite, writeLocked = false, onModify, onRemove } = props;
    const {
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
    } = useLeaveItemRecordViewModel(props);

    if (items.length === 0) return null;

    return (
        <>
            <WithdrawConfirmDialog
                isOpen={withdrawTarget !== null}
                description="Do you really want to remove this leave?"
                onCancel={() => setWithdrawTarget(null)}
                onConfirm={() => {
                    if (withdrawTarget) onRemove(withdrawTarget);
                    setWithdrawTarget(null);
                }}
            />
            <OptionMenu
                anchor={menu?.anchor ?? null}
                setAnchor={setAnchor}
                items={menuItems}
                onClick={(item) => {
                    if (!menu) return;
                    const id = menu.id;
                    if (item.id === 'modify') {
                        runModify(id, onModify);
                        return;
                    }
                    closeMenu();
                    if (item.id === 'withdraw') setWithdrawTarget(id);
                }}
            />
            <TimetableGrid
                items={items}
                hasFab={canWrite}
                getKey={(item) => item.id}
                renderItem={(item, index) => (
                    <EmployeeTimetableItem
                        key={item.id}
                        item={item}
                        isMenuOpen={menu?.id === item.id}
                        disabled={!canWrite || writeLocked || isPending(item.id) || isPast(item.date)}
                        index={index}
                        onMenuOpen={openMenu}
                    />
                )}
            />
        </>
    );
}
