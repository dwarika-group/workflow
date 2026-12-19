import { OptionMenu } from 'components';
import { VirtualizedGrid } from 'layouts';
import { ConfirmDialog, DialogInstances } from 'components';
import { RepeatingItem } from 'features/pipelines/repeating/series';
import type { RepeatingItemRecordProps } from './RepeatingItemRecord.types';
import { REPEATING_ITEM_GRID_MIN } from './RepeatingItemRecord.model';
import { useRepeatingItemRecordViewModel } from './RepeatingItemRecord.viewmodel';

export default function RepeatingItemRecord({
    items,
    canWrite = true,
    pendingIds,
    onPreview,
    onDiscontinue,
    hasNextPage,
    onReachedEnd,
}: RepeatingItemRecordProps) {
    const { menu, setAnchor, menuItems, handleMenuOpen, handleMenuClick, discontinueConfirm } =
        useRepeatingItemRecordViewModel(canWrite, pendingIds, onPreview);

    return (
        <>
            <DialogInstances of={discontinueConfirm}>
                {(discontinueId, { isOpen, close }) => (
                    <ConfirmDialog
                        isOpen={isOpen && !pendingIds.has(discontinueId)}
                        itemPresent={items.some(({ id }) => id === discontinueId)}
                        description="Do you really want to discontinue this rule?"
                        onCancel={close}
                        onConfirm={() => {
                            onDiscontinue(discontinueId);
                            close();
                        }}
                    />
                )}
            </DialogInstances>
            <OptionMenu
                anchor={menu && !pendingIds?.has(menu.id) ? menu.anchor : null}
                setAnchor={setAnchor}
                items={menuItems}
                onClick={(item) => handleMenuClick(item.id)}
            />
            <VirtualizedGrid
                items={items}
                minItemWidth={REPEATING_ITEM_GRID_MIN}
                hasFab={canWrite}
                getKey={(m) => m.id}
                hasNextPage={hasNextPage}
                onLoadMore={onReachedEnd}
                renderItem={(m, index) => (
                    <RepeatingItem
                        key={m.id}
                        record={m}
                        isMenuOpen={menu?.id === m.id && !pendingIds?.has(m.id)}
                        menuDisabled={pendingIds?.has(m.id)}
                        index={index}
                        canWrite={canWrite}
                        onMenuOpen={handleMenuOpen}
                    />
                )}
            />
        </>
    );
}
