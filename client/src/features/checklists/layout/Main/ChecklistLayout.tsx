import { DialogInstances } from 'components';
import { DialogItemScope } from 'components/Dialog/DialogItemScope';
import { useSelectableText } from 'hooks/useSelectableText';
import { PageLayout } from 'layouts/PageLayout';
import { ChecklistDialog } from 'features/checklists/dialog/Main';
import { BlueprintDialog } from 'features/checklists/dialog/Blueprint';
import { ChecklistItemRecord } from 'features/checklists/record/Main';
import { ChecklistRemarksDialog } from 'features/checklists/dialog/Remarks/ChecklistRemarksDialog';
import EmptyVector from 'features/checklists/vector/EmptyVector';
import { useChecklistLayoutViewModel } from './ChecklistLayout.viewmodel';

export default function ChecklistLayout() {
    useSelectableText(true);
    const {
        user,
        canWrite,
        tab,
        setTab,
        currentItems,
        disabledIds,
        pendingAddIds,
        currentHasNext,
        currentLoadMore,
        tabsWithBadges,
        createTaskLabel,
        dialogTypeId,
        taskDialog,
        blueprintDialog,
        handleConfirm,
        handleCheck,
        handleMenuAction,
        remarksDialog,
        saveRemarks,
        discontinueRepeating,
        discontinuingRuleIds,
    } = useChecklistLayoutViewModel();

    return (
        <PageLayout
            placeholder={{
                show: currentItems.length === 0,
                vector: <EmptyVector />,
                title: 'Nothing here yet',
                readModeDescription: 'Tasks will appear here',
                writeModeDescription: 'Tap + to create a task',
                canWrite: tab !== 'DELEGATED' || canWrite,
            }}
            fab={{
                show: true,
                tooltip: createTaskLabel,
                onClick: () => taskDialog.open({ typeId: dialogTypeId, initialData: null }),
            }}
            nav={{ tabs: tabsWithBadges, value: tab, onChange: setTab }}
            disableScroll
            overlay={
                <>
                    <DialogInstances of={taskDialog}>
                        {(instance, { isOpen, close }) => (
                            <ChecklistDialog
                                isOpen={isOpen}
                                typeId={instance.typeId}
                                textData={{ title: createTaskLabel }}
                                initialData={instance.initialData ?? undefined}
                                serverFieldErrors={instance.serverErrors}
                                onConfirm={(payload) => handleConfirm(payload, instance, close)}
                                onCancel={close}
                            />
                        )}
                    </DialogInstances>
                    <DialogInstances of={remarksDialog}>
                        {(draft, { isOpen, close }) => (
                            <DialogItemScope present={currentItems.some(({ id }) => id === draft.task.id)}>
                                <ChecklistRemarksDialog
                                    isOpen={isOpen}
                                    draft={draft}
                                    employeeId={user?.id ?? ''}
                                    onCancel={close}
                                    onSave={(saved, values) => saveRemarks(saved, values, close)}
                                />
                            </DialogItemScope>
                        )}
                    </DialogInstances>
                    <DialogInstances of={blueprintDialog}>
                        {(_, { isOpen, close }) => (
                            <BlueprintDialog
                                isOpen={isOpen}
                                onClose={close}
                                onDiscontinue={discontinueRepeating}
                                hiddenRuleIds={discontinuingRuleIds}
                            />
                        )}
                    </DialogInstances>
                </>
            }
        >
            <ChecklistItemRecord
                key={tab}
                items={currentItems}
                currentUserId={user?.id ?? ''}
                disabledIds={disabledIds}
                pendingAddIds={pendingAddIds}
                hasFab
                hasNextPage={currentHasNext}
                onReachedEnd={currentLoadMore}
                onCheckAction={handleCheck}
                onMenuAction={handleMenuAction}
            />
        </PageLayout>
    );
}
