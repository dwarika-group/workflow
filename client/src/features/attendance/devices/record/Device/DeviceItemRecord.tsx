import { DialogItemScope } from 'components/Dialog/DialogItemScope';
import { DialogInstances, OptionMenu } from 'components';
import { VirtualizedGrid } from 'layouts';
import { DeviceItem } from 'features/attendance/devices/series/Device';
import { DeviceDialog } from 'features/attendance/devices/dialog/Device';
import type { DeviceItemRecordProps } from './DeviceItemRecord.types';
import { DEVICE_ITEM_GRID_MIN } from './DeviceItemRecord.model';
import { useDeviceItemRecordViewModel } from './DeviceItemRecord.viewmodel';

export default function DeviceItemRecord({
    items,
    hasFab,
    pendingIds,
    onEdit,
    onEmployees,
    onRepair,
    onDebug,
    onRestore,
    onRemove,
}: DeviceItemRecordProps) {
    const { menu, setAnchor, previewDialog, previewDeviceOf, menuItems, handleMenuClick, handleMenuOpen } =
        useDeviceItemRecordViewModel(items, onEdit, onEmployees, onRepair, onDebug, onRestore, onRemove, pendingIds);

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
                items={items}
                minItemWidth={DEVICE_ITEM_GRID_MIN}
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
