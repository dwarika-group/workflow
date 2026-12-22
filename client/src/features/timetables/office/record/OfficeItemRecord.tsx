import { DialogInstances, OptionMenu } from 'components';
import { TimetableGrid, WithdrawConfirmDialog } from 'features/timetables/shared/series';
import { EmployeeTimetableItem } from 'features/timetables/shared/series/EmployeeTimetableItem';
import type { OfficeItemRecordProps } from './OfficeItemRecord.types';
import { useOfficeItemRecordViewModel } from './OfficeItemRecord.viewmodel';
import { useModuleMode } from 'providers/AuthProvider';

export function OfficeItemRecord(props: OfficeItemRecordProps) {
    const { items, canWrite, resetKey, onModify, onRemove, pendingAddIds } = props;
    const { writeLocked } = useModuleMode('TIMETABLES');
    const { menu, openMenu, closeMenu, setAnchor, runModify, withdrawConfirm, isPast, menuItems } =
        useOfficeItemRecordViewModel(props);

    return (
        <>
            <DialogInstances of={withdrawConfirm}>
                {(withdrawId, { isOpen, close }) => (
                    <WithdrawConfirmDialog
                        isOpen={isOpen}
                        itemPresent={items.some(({ id }) => id === withdrawId)}
                        description="Do you really want to remove this closure?"
                        onCancel={close}
                        onConfirm={() => {
                            onRemove(withdrawId);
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
                    if (!menu) return;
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
                        disabled={
                            !canWrite || writeLocked || (pendingAddIds?.has(item.id) ?? false) || isPast(item.date)
                        }
                        index={index}
                        onMenuOpen={openMenu}
                    />
                )}
            />
        </>
    );
}
