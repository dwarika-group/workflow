import { OptionMenu } from 'components';
import { VirtualizedGrid } from 'layouts';
import { ConfirmDialog } from 'components';
import { EmployeeItem } from 'features/employees/series/Main';
import type { EmployeeItemRecordProps } from './EmployeeItemRecord.types';
import { EMPLOYEE_ITEM_GRID_MIN } from './EmployeeItemRecord.model';
import { useEmployeeItemRecordViewModel } from './EmployeeItemRecord.viewmodel';

export default function EmployeeItemRecord({
    items,
    is_deleted,
    canWrite = true,
    canReadPerformance = true,
    canWritePerformance = true,
    canReadAttendance = true,
    canWriteAttendance = true,
    authEmployeeId,
    onView,
    onEdit,
    onDelete,
    onRestore,
    onPerformance,
    onAttendance,
    pendingAddIds,
    pendingUpdateIds,
    pendingDeactivateIds,
    pendingReactivateIds,
}: EmployeeItemRecordProps) {
    const {
        menu,
        setMenu,
        setAnchor,
        deleteTarget,
        setDeleteTarget,
        restoreTarget,
        setRestoreTarget,
        setLoadingItem,
        menuItems,
        menuOpen,
        handleMenuOpen,
    } = useEmployeeItemRecordViewModel(
        items,
        is_deleted,
        canWrite,
        canReadPerformance,
        canWritePerformance,
        canReadAttendance,
        canWriteAttendance,
        authEmployeeId,
        pendingAddIds,
        pendingUpdateIds,
        pendingDeactivateIds,
        pendingReactivateIds,
    );

    return (
        <>
            <ConfirmDialog
                isOpen={deleteTarget !== null}
                itemPresent={items.some(({ id }) => id === deleteTarget)}
                description="Do you really want to deactivate this employee?"
                onCancel={() => setDeleteTarget(null)}
                onConfirm={() => {
                    if (deleteTarget) onDelete(deleteTarget);
                    setDeleteTarget(null);
                }}
            />
            <ConfirmDialog
                isOpen={restoreTarget !== null}
                itemPresent={items.some(({ id }) => id === restoreTarget)}
                description="Do you really want to reactivate this employee?"
                onCancel={() => setRestoreTarget(null)}
                onConfirm={() => {
                    if (restoreTarget) onRestore?.(restoreTarget);
                    setRestoreTarget(null);
                }}
            />
            <OptionMenu
                anchor={menuOpen ? menu!.anchor : null}
                setAnchor={setAnchor}
                items={menuItems}
                onClick={(menuItem, ready) => {
                    if (!menu) return;
                    const id = menu.id;
                    if (menuItem.id === 'view' || menuItem.id === 'edit') {
                        const action = menuItem.id as 'view' | 'edit';
                        setLoadingItem({ id, action });
                        return (action === 'view' ? onView(id, ready) : onEdit(id, ready)).finally(() => {
                            setLoadingItem(null);
                            setMenu(null);
                        });
                    }
                    setMenu(null);
                    if (menuItem.id === 'PERFORMANCE') onPerformance?.(id);
                    if (menuItem.id === 'ATTENDANCE') onAttendance?.(id);
                    if (menuItem.id === 'delete') setDeleteTarget(id);
                    if (menuItem.id === 'restore') setRestoreTarget(id);
                }}
            />
            <VirtualizedGrid
                items={items}
                minItemWidth={EMPLOYEE_ITEM_GRID_MIN}
                hasFab={!is_deleted && canWrite}
                getKey={(item) => item.id}
                renderItem={(item, index) => (
                    <EmployeeItem
                        key={item.id}
                        item={item}
                        is_deleted={is_deleted}
                        isMenuOpen={menuOpen && menu?.id === item.id}
                        index={index}
                        onMenuOpen={handleMenuOpen}
                    />
                )}
            />
        </>
    );
}
