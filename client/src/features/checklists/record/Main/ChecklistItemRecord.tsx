import { OptionMenu } from 'components';
import { VirtualizedGrid } from 'layouts';
import { ConfirmDialog } from 'components';
import { ChecklistItem } from 'features/checklists/series/Main';
import type { ChecklistItemRecordProps, MenuActionPayload } from './ChecklistItemRecord.types';
import { GRID_MIN } from './ChecklistItemRecord.model';
import { useChecklistItemRecordViewModel } from './ChecklistItemRecord.viewmodel';

export default function ChecklistItemRecord({
    items,
    currentUserId,
    disabledIds,
    pendingAddIds,
    hasFab,
    hasNextPage,
    onReachedEnd,
    onCheckAction,
    onMenuAction,
}: ChecklistItemRecordProps) {
    const { pendingConfirm, setPendingConfirm, menu, setMenu, setAnchor, menuItems, handleMenuOpen } =
        useChecklistItemRecordViewModel(items, currentUserId, pendingAddIds);
    return (
        <>
            <ConfirmDialog
                isOpen={pendingConfirm !== null}
                itemPresent={items.some(({ id }) => id === pendingConfirm?.id)}
                description="Do you really want to withdraw this task?"
                onCancel={() => setPendingConfirm(null)}
                onConfirm={() => {
                    if (!pendingConfirm) return;
                    onMenuAction(pendingConfirm);
                    setPendingConfirm(null);
                }}
            />
            <OptionMenu
                anchor={menu && !disabledIds.has(menu.id) && !pendingAddIds.has(menu.id) ? menu.anchor : null}
                setAnchor={setAnchor}
                items={menuItems}
                onClick={(item) => {
                    if (!menu || disabledIds.has(menu.id) || pendingAddIds.has(menu.id)) return;
                    setMenu(null);
                    const payload = {
                        id: menu.id,
                        type: item.id as MenuActionPayload['type'],
                    };
                    if (payload.type === 'withdraw') setPendingConfirm(payload);
                    else onMenuAction(payload);
                }}
            />
            <VirtualizedGrid
                items={items}
                minItemWidth={GRID_MIN}
                hasFab={hasFab}
                getKey={(item) => item.id}
                hasNextPage={hasNextPage}
                onLoadMore={onReachedEnd}
                renderItem={(item, index) => (
                    <ChecklistItem
                        key={item.id}
                        item={item}
                        isDisabled={disabledIds.has(item.id) || pendingAddIds.has(item.id)}
                        isMenuOpen={menu?.id === item.id}
                        currentUserId={currentUserId}
                        index={index}
                        onCheckAction={onCheckAction}
                        onMenuOpen={handleMenuOpen}
                    />
                )}
            />
        </>
    );
}
