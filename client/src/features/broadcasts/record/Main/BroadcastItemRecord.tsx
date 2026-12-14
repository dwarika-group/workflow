import { OptionMenu, ConfirmDialog } from 'components';
import { VirtualizedGrid } from 'layouts';
import { BroadcastItem } from 'features/broadcasts/series/Main';
import type { BroadcastItemRecordProps } from './BroadcastItemRecord.types';
import { BROADCAST_ITEM_GRID_MIN } from './BroadcastItemRecord.model';
import { useBroadcastItemRecordViewModel } from './BroadcastItemRecord.viewmodel';

export default function BroadcastItemRecord({
    items,
    canWrite = true,
    onPreview,
    onWithdraw,
    onDiscontinue,
    onResend,
    hasNextPage,
    onReachedEnd,
    pendingAddIds,
}: BroadcastItemRecordProps) {
    const {
        menu,
        setMenu,
        setAnchor,
        setLoadingPreviewId,
        pendingConfirm,
        setPendingConfirm,
        menuItems,
        handleMenuOpen,
    } = useBroadcastItemRecordViewModel(items, canWrite, pendingAddIds);

    return (
        <>
            <ConfirmDialog
                isOpen={pendingConfirm?.type === 'withdraw' || pendingConfirm?.type === 'discontinue'}
                itemPresent={items.some(({ id }) => id === pendingConfirm?.id)}
                description={
                    pendingConfirm?.type === 'discontinue'
                        ? 'Do you really want to discontinue this rule?'
                        : 'Do you really want to withdraw this broadcast?'
                }
                onCancel={() => setPendingConfirm(null)}
                onConfirm={() => {
                    if (!pendingConfirm) return;
                    if (pendingConfirm.type === 'withdraw') onWithdraw(pendingConfirm.id);
                    if (pendingConfirm.type === 'discontinue') onDiscontinue(pendingConfirm.id);
                    setPendingConfirm(null);
                }}
            />
            <OptionMenu
                anchor={menu?.anchor ?? null}
                setAnchor={setAnchor}
                items={menuItems}
                onClick={(item) => {
                    if (!menu) return;
                    const id = menu.id;
                    if (item.id === 'preview') {
                        setLoadingPreviewId(id);
                        return onPreview(id).finally(() => {
                            setLoadingPreviewId(null);
                            setMenu(null);
                        });
                    }
                    setMenu(null);
                    if (item.id === 'resend') onResend(id);
                    if (item.id === 'withdraw' || item.id === 'discontinue') {
                        setPendingConfirm({ id, type: item.id });
                    }
                }}
            />
            <VirtualizedGrid
                items={items}
                minItemWidth={BROADCAST_ITEM_GRID_MIN}
                hasFab={canWrite}
                getKey={(m) => m.id}
                hasNextPage={hasNextPage}
                onLoadMore={onReachedEnd}
                renderItem={(m, index) => (
                    <BroadcastItem
                        key={m.id}
                        record={m}
                        isMenuOpen={menu?.id === m.id}
                        index={index}
                        onMenuOpen={handleMenuOpen}
                    />
                )}
            />
        </>
    );
}
