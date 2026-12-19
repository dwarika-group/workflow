import { DialogInstances } from 'components';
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
        broadcastDialog,
        viewRecordOf,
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
                onClick: () =>
                    broadcastDialog.open({ mode: 'compose', broadcastId: null, viewRecord: null, composeData: null }),
            }}
            nav={{ tabs: navTabs, value: tab, onChange: setTab }}
            overlay={
                <DialogInstances of={broadcastDialog} live={viewRecordOf}>
                    {(instance, { isOpen, close, live }) => (
                        <DialogItemScope
                            present={
                                !instance.broadcastId || tabBroadcasts.some(({ id }) => id === instance.broadcastId)
                            }
                        >
                            <BroadcastDialog
                                isOpen={isOpen}
                                mode={instance.mode}
                                viewRecord={live}
                                initialData={
                                    instance.mode === 'compose' ? (instance.composeData ?? undefined) : undefined
                                }
                                serverFieldErrors={instance.mode === 'compose' ? instance.serverErrors : undefined}
                                onSend={(payload) => handleSend(payload, close)}
                                onCancel={close}
                            />
                        </DialogItemScope>
                    )}
                </DialogInstances>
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
