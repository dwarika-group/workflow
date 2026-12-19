import { forwardRef, useCallback, useEffect, useImperativeHandle, useRef } from 'react';
import { VirtualizedMasonryGrid } from 'layouts';
import { DialogListBinding, useBindDialogItems } from 'components/Dialog/itemBinding';
import { rowFilesPreviewKey, taskFilesPreviewKey } from 'features/chainlists/timeline/series/ProjectTaskRow.model';
import { ConfirmDialog, DialogInstances, useDialog } from 'components';
import WorkspaceTaskItem from './WorkspaceTaskItem';
import { useWorkspaceViewModel } from './WorkspaceView.viewmodel';
import { WORKSPACE_TASK_GRID_MIN } from './WorkspaceView.model';
import type { WorkspaceSlotHandle, WorkspaceTask, WorkspaceViewOwnProps } from './WorkspaceView.types';

const WorkspaceView = forwardRef<WorkspaceSlotHandle, WorkspaceViewOwnProps>(function WorkspaceView(
    { canWrite, writeLocked, projects, pendingIds, blueprints, hasFreshBlueprints, filters, onStateChange },
    ref,
) {
    const vm = useWorkspaceViewModel({
        blueprints,
        projects,
        pendingIds,
        hasFreshBlueprints,
        filters,
    });
    const {
        tasks,
        tasksHasNextPage,
        persistExpansion,
        loadMoreTasks,
        resolveTask,
        searchTasks,
        uploadTaskFiles,
        saveRemarks,
        chooseDoer,
        pendingDoerChoices,
        deleteTaskAttachment,
        deleteFormPhoto,
        removeRow,
    } = vm;

    const bindItem = useBindDialogItems([
        ...new Set(tasks.flatMap(({ id, row_id }) => [taskFilesPreviewKey(id), rowFilesPreviewKey(row_id)])),
    ]);

    useImperativeHandle(ref, () => ({ searchTasks }), [searchTasks]);

    const onStateChangeRef = useRef(onStateChange);
    useEffect(() => {
        onStateChangeRef.current = onStateChange;
    }, [onStateChange]);
    useEffect(() => {
        onStateChangeRef.current({ tasks, tasksHasNextPage });
    }, [tasks, tasksHasNextPage]);

    const removeRowConfirm = useDialog<string>();

    const handleRequestRemoveRow = useCallback((rowId: string) => removeRowConfirm.open(rowId), [removeRowConfirm]);

    return (
        <DialogListBinding.Provider value={bindItem}>
            <VirtualizedMasonryGrid
                items={tasks}
                preserveColumnPlacement={false}
                minItemWidth={WORKSPACE_TASK_GRID_MIN}
                hasNextPage={tasksHasNextPage}
                onLoadMore={loadMoreTasks}
                getKey={(task: WorkspaceTask) => task.id}
                renderItem={(task: WorkspaceTask, index) => {
                    const steps = blueprints.find((b) => b.id === task.blueprint_id)?.steps ?? [];
                    const stepIndex = steps.findIndex((s) => s.id === task.step_id);
                    const step = stepIndex === -1 ? undefined : steps[stepIndex];
                    return (
                        <WorkspaceTaskItem
                            task={task}
                            canWrite={canWrite}
                            persistExpansion={persistExpansion}
                            writeDisabled={writeLocked}
                            actionsPending={
                                pendingIds.has(task.id) ||
                                pendingIds.has(task.row_id) ||
                                pendingIds.has(task.step_id) ||
                                pendingIds.has(task.blueprint_id) ||
                                pendingIds.has(task.project_id)
                            }
                            pendingDoerChoice={pendingDoerChoices.get(task.id)}
                            step={step}
                            stepNumber={stepIndex + 1}
                            index={index}
                            onResolve={resolveTask}
                            onUploadFiles={uploadTaskFiles}
                            onDeleteAttachment={deleteTaskAttachment}
                            onDeleteFormPhoto={deleteFormPhoto}
                            onSaveRemarks={saveRemarks}
                            onChooseDoer={chooseDoer}
                            onRemoveRow={handleRequestRemoveRow}
                        />
                    );
                }}
            />
            <DialogInstances of={removeRowConfirm}>
                {(rowId, { isOpen, close }) => (
                    <ConfirmDialog
                        isOpen={isOpen}
                        itemPresent={tasks.some(({ row_id }) => row_id === rowId)}
                        description="Do you really want to remove this entry?"
                        onCancel={close}
                        onConfirm={() => {
                            removeRow(rowId);
                            close();
                        }}
                    />
                )}
            </DialogInstances>
        </DialogListBinding.Provider>
    );
});

export default WorkspaceView;
