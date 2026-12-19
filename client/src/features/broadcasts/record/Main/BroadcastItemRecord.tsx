import { OptionMenu, ConfirmDialog, DialogInstances } from 'components';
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
        confirm,
        menuItems,
        handleMenuOpen,
    } = useBroadcastItemRecordViewModel(items, canWrite, pendingAddIds);

    return (
        <>
            <DialogInstances of={confirm}>
                {(pending, { isOpen, close }) => (
                    <ConfirmDialog
                        isOpen={isOpen}
                        itemPresent={items.some(({ id }) => id === pending.id)}
                        description={
                            pending.type === 'discontinue'
                                ? 'Do you really want to discontinue this rule?'
                                : 'Do you really want to withdraw this broadcast?'
                        }
                        onCancel={close}
                        onConfirm={() => {
                            if (pending.type === 'withdraw') onWithdraw(pending.id);
                            if (pending.type === 'discontinue') onDiscontinue(pending.id);
                            close();
                        }}
                    />
                )}
            </DialogInstances>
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
                        confirm.open({ id, type: item.id });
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
