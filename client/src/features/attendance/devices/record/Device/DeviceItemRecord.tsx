import { DialogItemScope } from 'components/Dialog/DialogItemScope';
import { OptionMenu } from 'components';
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
    const { menu, setAnchor, previewTarget, setPreviewTarget, menuItems, handleMenuClick, handleMenuOpen } =
        useDeviceItemRecordViewModel(items, onEdit, onEmployees, onRepair, onDebug, onRestore, onRemove, pendingIds);

    return (
        <>
            <DialogItemScope present={items.some(({ id }) => id === previewTarget?.id)}>
                <DeviceDialog
                    isOpen={previewTarget !== null}
                    mode="view"
                    initialData={previewTarget}
                    onCancel={() => setPreviewTarget(null)}
                />
            </DialogItemScope>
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
