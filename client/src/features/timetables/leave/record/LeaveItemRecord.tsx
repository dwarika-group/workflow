import { DialogInstances, OptionMenu } from 'components';
import { EmployeeTimetableItem } from 'features/timetables/shared/series/EmployeeTimetableItem';
import { MODIFY_WITHDRAW_ACTIONS_MENU, TimetableGrid, WithdrawConfirmDialog } from 'features/timetables/shared/series';
import type { LeaveItemRecordProps } from './LeaveItemRecord.types';
import { useLeaveItemRecordViewModel } from './LeaveItemRecord.viewmodel';

export function LeaveItemRecord(props: LeaveItemRecordProps) {
    const { items, canWrite, resetKey, ownEmployeeId, writeLocked = false, onModify, onRemove } = props;
    const { menu, openMenu, closeMenu, setAnchor, runModify, withdrawConfirm, isPending, isPast } =
        useLeaveItemRecordViewModel(props);
    const canEdit = (item: (typeof items)[number]) =>
        (item.employee_id === ownEmployeeId || (canWrite && !writeLocked)) && !isPending(item.id) && !isPast(item.date);
    const menuTarget = items.find(({ id }) => id === menu?.id);
    const canWithdraw = (withdrawId: string) => items.some((item) => item.id === withdrawId && canEdit(item));
    const menuItems =
        menuTarget && canEdit(menuTarget)
            ? MODIFY_WITHDRAW_ACTIONS_MENU
            : MODIFY_WITHDRAW_ACTIONS_MENU.map((item) => ({ ...item, disabled: true }));

    return (
        <>
            <DialogInstances of={withdrawConfirm}>
                {(withdrawId, { isOpen, close }) => (
                    <WithdrawConfirmDialog
                        isOpen={isOpen}
                        itemPresent={canWithdraw(withdrawId)}
                        description="Do you really want to remove this leave?"
                        onCancel={close}
                        onConfirm={() => {
                            if (canWithdraw(withdrawId)) onRemove(withdrawId);
                            close();
                        }}
                    />
                )}
            </DialogInstances>
            <OptionMenu
                anchor={menu?.anchor ?? null}
                setAnchor={setAnchor}
                items={menuItems}
                onClick={(item) => {
                    if (!menu || !menuTarget || !canEdit(menuTarget)) return;
                    const id = menu.id;
                    if (item.id === 'modify') {
                        runModify(id, onModify);
                        return;
                    }
                    closeMenu();
                    if (item.id === 'withdraw') withdrawConfirm.open(id);
                }}
            />
            <TimetableGrid
                items={items}
                hasFab={canWrite}
                resetKey={resetKey}
                getKey={(item) => item.id}
                renderItem={(item, index) => (
                    <EmployeeTimetableItem
                        key={item.id}
                        item={item}
                        isMenuOpen={menu?.id === item.id}
                        disabled={!canEdit(item)}
                        index={index}
                        onMenuOpen={openMenu}
                    />
                )}
            />
        </>
    );
}
