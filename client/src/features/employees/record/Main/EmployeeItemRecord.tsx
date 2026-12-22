import { OptionMenu } from 'components';
import { VirtualizedGrid } from 'layouts';
import { useLocalPagination } from 'hooks/useLocalPagination';
import { ConfirmDialog, DialogInstances } from 'components';
import { EmployeeItem } from 'features/employees/series/Main';
import type { EmployeeItemRecordProps } from './EmployeeItemRecord.types';
import { EMPLOYEE_ITEM_GRID_MIN } from './EmployeeItemRecord.model';
import { useEmployeeItemRecordViewModel } from './EmployeeItemRecord.viewmodel';

export default function EmployeeItemRecord({
    items,
    paginationResetKey,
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
        deleteConfirm,
        restoreConfirm,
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
    const { visibleItems, hasNextPage, loadMore } = useLocalPagination('EMPLOYEES', items, paginationResetKey);

    return (
        <>
            <DialogInstances of={deleteConfirm}>
                {(deleteId, { isOpen, close }) => (
                    <ConfirmDialog
                        isOpen={isOpen}
                        itemPresent={items.some(({ id }) => id === deleteId)}
                        description="Do you really want to deactivate this employee?"
                        onCancel={close}
                        onConfirm={() => {
                            onDelete(deleteId);
                            close();
                        }}
                    />
                )}
            </DialogInstances>
            <DialogInstances of={restoreConfirm}>
                {(restoreId, { isOpen, close }) => (
                    <ConfirmDialog
                        isOpen={isOpen}
                        itemPresent={items.some(({ id }) => id === restoreId)}
                        description="Do you really want to reactivate this employee?"
                        onCancel={close}
                        onConfirm={() => {
                            onRestore?.(restoreId);
                            close();
                        }}
                    />
                )}
            </DialogInstances>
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
                    if (menuItem.id === 'delete') deleteConfirm.open(id);
                    if (menuItem.id === 'restore') restoreConfirm.open(id);
                }}
            />
            <VirtualizedGrid
                key={paginationResetKey}
                items={visibleItems}
                hasNextPage={hasNextPage}
                onLoadMore={loadMore}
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
