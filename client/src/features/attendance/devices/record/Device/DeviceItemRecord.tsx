import { DialogItemScope } from 'components/Dialog/DialogItemScope';
import { DialogInstances, OptionMenu } from 'components';
import { VirtualizedGrid } from 'layouts';
import { useLocalPagination } from 'hooks/useLocalPagination';
import { DeviceItem } from 'features/attendance/devices/series/Device';
import { DeviceDialog } from 'features/attendance/devices/dialog/Device';
import type { DeviceItemRecordProps } from './DeviceItemRecord.types';
import { EMPLOYEE_ITEM_GRID_MIN } from 'features/employees/record/Main/EmployeeItemRecord.model';
import { useDeviceItemRecordViewModel } from './DeviceItemRecord.viewmodel';

export default function DeviceItemRecord({
    items,
    resetKey,
    serverPage,
    hasFab,
    pendingIds,
    onEdit,
    onRemove,
}: DeviceItemRecordProps) {
    const local = useLocalPagination('ATTENDANCE', items, resetKey);
    const visibleItems = serverPage ? items : local.visibleItems;
    const hasNextPage = serverPage ? serverPage.hasNextPage : local.hasNextPage;
    const loadMore = serverPage ? serverPage.onLoadMore : local.loadMore;
    const { menu, setAnchor, previewDialog, previewDeviceOf, menuItems, handleMenuClick, handleMenuOpen } =
        useDeviceItemRecordViewModel(items, onEdit, onRemove, pendingIds);

    return (
        <>
            <DialogInstances of={previewDialog} live={previewDeviceOf}>
                {(snapshot, { isOpen, close, live }) => (
                    <DialogItemScope present={items.some(({ id }) => id === snapshot.id)}>
                        <DeviceDialog isOpen={isOpen} mode="view" initialData={live} onCancel={close} />
                    </DialogItemScope>
                )}
            </DialogInstances>
            <OptionMenu
                anchor={menu?.anchor ?? null}
                setAnchor={setAnchor}
                items={menuItems}
                onClick={(menuItem) => handleMenuClick(menuItem.id)}
            />
            <VirtualizedGrid
                key={resetKey}
                items={visibleItems}
                hasNextPage={hasNextPage}
                onLoadMore={loadMore}
                minItemWidth={EMPLOYEE_ITEM_GRID_MIN}
                hasFab={hasFab}
                getKey={(item) => item.id}
                renderItem={(item, index) => (
                    <DeviceItem
                        key={item.id}
                        item={item}
                        isMenuOpen={menu?.id === item.id}
                        index={index}
                        pending={pendingIds?.has(item.id) ?? false}
                        onMenuOpen={handleMenuOpen}
                    />
                )}
            />
        </>
    );
}
