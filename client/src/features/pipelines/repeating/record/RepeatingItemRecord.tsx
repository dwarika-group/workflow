import { OptionMenu } from 'components';
import { VirtualizedGrid } from 'layouts';
import { ConfirmDialog } from 'components';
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
    const { menu, setAnchor, menuItems, handleMenuOpen, handleMenuClick, discontinueTarget, setDiscontinueTarget } =
        useRepeatingItemRecordViewModel(canWrite, pendingIds, onPreview);

    return (
        <>
            <ConfirmDialog
                isOpen={discontinueTarget !== null && !pendingIds.has(discontinueTarget)}
                itemPresent={items.some(({ id }) => id === discontinueTarget)}
                description="Do you really want to discontinue this rule?"
                onCancel={() => setDiscontinueTarget(null)}
                onConfirm={() => {
                    if (discontinueTarget) onDiscontinue(discontinueTarget);
                    setDiscontinueTarget(null);
                }}
            />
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
