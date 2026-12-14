import { DialogItemScope } from 'components/Dialog/DialogItemScope';
import { PageLayout } from 'layouts/PageLayout';
import EmptyVector from 'features/broadcasts/vector/EmptyVector';
import { BroadcastDialog } from 'features/broadcasts/dialog/Main';
import { BroadcastItemRecord } from 'features/broadcasts/record/Main';
import { TABS } from './BroadcastLayout.model';
import { useBroadcastLayoutViewModel } from './BroadcastLayout.viewmodel';

export default function BroadcastLayout() {
    const {
        canWrite,
        writeLocked,
        tab,
        setTab,
        tabBroadcasts,
        tabHasNext,
        scheduledBroadcasts,
        dialogOpen,
        setDialogOpen,
        dialogMode,
        setDialogMode,
        dialogBroadcastId,
        setDialogBroadcastId,
        viewRecord,
        setViewRecord,
        composeData,
        setComposeData,
        composeServerErrors,
        clearComposeServerErrors,
        pendingAddIds,
        handleSend,
        handleWithdraw,
        handleDiscontinue,
        handlePreview,
        handleResend,
        handleReachedEnd,
    } = useBroadcastLayoutViewModel();

    const navTabs = TABS.map((t) => ({
        ...t,
        badge: t.id === 'SCHEDULED' ? scheduledBroadcasts.length : undefined,
    }));

    return (
        <PageLayout
            disableScroll
            placeholder={{
                show: tabBroadcasts.length === 0,
                vector: <EmptyVector />,
                title: 'Nothing here yet',
                readModeDescription: 'Broadcasts will appear here',
                writeModeDescription: 'Tap + to create a broadcast',
                canWrite,
            }}
            fab={{
                show: canWrite,
                disabled: writeLocked,
                tooltip: 'Create broadcast',
                onClick: () => {
                    setDialogBroadcastId(null);
                    setComposeData(null);
                    setDialogMode('compose');
                    setDialogOpen(true);
                    clearComposeServerErrors();
                },
            }}
            nav={{ tabs: navTabs, value: tab, onChange: setTab }}
            overlay={
                <DialogItemScope
                    present={!dialogBroadcastId || tabBroadcasts.some(({ id }) => id === dialogBroadcastId)}
                >
                    <BroadcastDialog
                        isOpen={dialogOpen}
                        mode={dialogMode}
                        viewRecord={dialogMode === 'view' ? (viewRecord ?? undefined) : undefined}
                        initialData={dialogMode === 'compose' ? (composeData ?? undefined) : undefined}
                        serverFieldErrors={dialogMode === 'compose' ? composeServerErrors : undefined}
                        onSend={handleSend}
                        onCancel={() => {
                            setDialogOpen(false);
                            setViewRecord(null);
                            setComposeData(null);
                        }}
                    />
                </DialogItemScope>
            }
        >
            <BroadcastItemRecord
                items={tabBroadcasts}
                canWrite={canWrite}
                onPreview={handlePreview}
                onWithdraw={handleWithdraw}
                onDiscontinue={handleDiscontinue}
                onResend={handleResend}
                hasNextPage={tabHasNext}
                onReachedEnd={handleReachedEnd}
                pendingAddIds={pendingAddIds}
            />
        </PageLayout>
    );
}
