import { OptionMenu } from 'components';
import { VirtualizedGrid } from 'layouts';
import { ConfirmDialog, DialogInstances } from 'components';
import { DiscreditItem } from 'features/performance/discredit/series';
import { DISCREDIT_ITEM_GRID_MIN } from './DiscreditItemRecord.model';
import type { DiscreditItemRecordProps } from './DiscreditItemRecord.types';
import { useDiscreditItemRecordViewModel } from './DiscreditItemRecord.viewmodel';

export function DiscreditItemRecord({
    discredits,
    onEdit,
    onWithdraw,
    pendingAddIds,
    canWrite,
    hasFab,
    hasNextPage,
    onReachedEnd,
}: DiscreditItemRecordProps) {
    const { menu, setAnchor, withdrawConfirm, menuItems, handleMenuOpen, handleMenuClick } =
        useDiscreditItemRecordViewModel(canWrite, pendingAddIds, onEdit);

    if (discredits.length === 0) return null;

    return (
        <>
            <DialogInstances of={withdrawConfirm}>
                {(withdrawId, { isOpen, close }) => (
                    <ConfirmDialog
                        isOpen={isOpen && !pendingAddIds.has(withdrawId)}
                        itemPresent={discredits.some(({ id }) => id === withdrawId)}
                        description="Do you really want to withdraw this discredit?"
                        onCancel={close}
                        onConfirm={() => {
                            if (!pendingAddIds.has(withdrawId)) onWithdraw(withdrawId);
                            close();
                        }}
                    />
                )}
            </DialogInstances>
            <OptionMenu
                anchor={menu && !pendingAddIds.has(menu.id) ? menu.anchor : null}
                setAnchor={setAnchor}
                items={menuItems}
                onClick={(item) => handleMenuClick(item.id)}
            />
            <VirtualizedGrid
                items={discredits}
                minItemWidth={DISCREDIT_ITEM_GRID_MIN}
                hasFab={hasFab}
                getKey={(d) => d.id}
                hasNextPage={hasNextPage}
                onLoadMore={onReachedEnd}
                renderItem={(d, index) => (
                    <DiscreditItem
                        key={d.id}
                        item={d}
                        canWrite={canWrite}
                        isMenuOpen={menu?.id === d.id && !pendingAddIds.has(d.id)}
                        menuDisabled={pendingAddIds.has(d.id)}
                        index={index}
                        onMenuOpen={handleMenuOpen}
                    />
                )}
            />
        </>
    );
}
