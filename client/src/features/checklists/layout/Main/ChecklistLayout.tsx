import { useSelectableText } from 'hooks/useSelectableText';
import { PageLayout } from 'layouts/PageLayout';
import { ChecklistDialog } from 'features/checklists/dialog/Main';
import { BlueprintDialog } from 'features/checklists/dialog/Blueprint';
import { ChecklistItemRecord } from 'features/checklists/record/Main';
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
        dialogOpen,
        setDialogOpen,
        dialogInitialData,
        setDialogInitialData,
        dialogServerErrors,
        clearDialogServerErrors,
        blueprintOpen,
        setBlueprintOpen,
        handleConfirm,
        handleCheck,
        handleMenuAction,
        discontinueRepeating,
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
                onClick: () => {
                    setDialogInitialData(null);
                    setDialogOpen(true);
                    clearDialogServerErrors();
                },
            }}
            nav={{ tabs: tabsWithBadges, value: tab, onChange: setTab }}
            disableScroll
            overlay={
                <>
                    <ChecklistDialog
                        isOpen={dialogOpen}
                        typeId={dialogTypeId}
                        textData={{ title: createTaskLabel }}
                        initialData={dialogInitialData ?? undefined}
                        serverFieldErrors={dialogServerErrors}
                        onConfirm={handleConfirm}
                        onCancel={() => {
                            setDialogOpen(false);
                            setDialogInitialData(null);
                        }}
                    />
                    <BlueprintDialog
                        isOpen={blueprintOpen}
                        onClose={() => setBlueprintOpen(false)}
                        onDiscontinue={discontinueRepeating}
                    />
                </>
            }
        >
            <ChecklistItemRecord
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
