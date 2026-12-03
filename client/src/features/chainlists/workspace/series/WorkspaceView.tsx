import { forwardRef, useCallback, useEffect, useImperativeHandle, useRef, useState } from 'react';
import { VirtualizedMasonryGrid } from 'layouts';
import { ConfirmDialog } from 'components';
import WorkspaceTaskItem from './WorkspaceTaskItem';
import { useWorkspaceViewModel } from './WorkspaceView.viewmodel';
import { WORKSPACE_TASK_GRID_MIN } from './WorkspaceView.model';
import type { WorkspaceSlotHandle, WorkspaceTask, WorkspaceViewOwnProps } from './WorkspaceView.types';

const WorkspaceView = forwardRef<WorkspaceSlotHandle, WorkspaceViewOwnProps>(function WorkspaceView(
    {
        canWrite,
        writeLocked,
        projects,
        pendingIds,
        blueprintOptions,
        blueprints,
        hasFreshBlueprints,
        filters,
        onStateChange,
    },
    ref,
) {
    const vm = useWorkspaceViewModel({
        blueprintOptions,
        blueprints,
        projects,
        pendingIds,
        hasFreshBlueprints,
        filters,
    });
    const {
        dialogOpen,
        openDialog,
        closeDialog,
        selectBlueprint,
        selectedBlueprint,
        tasks,
        tasksHasNextPage,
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

    useImperativeHandle(ref, () => ({ openDialog, closeDialog, selectBlueprint, searchTasks }), [
        openDialog,
        closeDialog,
        selectBlueprint,
        searchTasks,
    ]);

    const onStateChangeRef = useRef(onStateChange);
    useEffect(() => {
        onStateChangeRef.current = onStateChange;
    }, [onStateChange]);
    useEffect(() => {
        onStateChangeRef.current({ selectedBlueprint, dialogOpen, tasks, tasksHasNextPage });
    }, [selectedBlueprint, dialogOpen, tasks, tasksHasNextPage]);

    const [removeRowTarget, setRemoveRowTarget] = useState<string | null>(null);

    const handleRequestRemoveRow = useCallback((rowId: string) => setRemoveRowTarget(rowId), []);

    return (
        <>
            <VirtualizedMasonryGrid
                items={tasks}
                minItemWidth={WORKSPACE_TASK_GRID_MIN}
                hasFab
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
                            writeDisabled={
                                writeLocked ||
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
            <ConfirmDialog
                isOpen={removeRowTarget !== null}
                description="Do you really want to remove this entry?"
                onCancel={() => setRemoveRowTarget(null)}
                onConfirm={() => {
                    if (removeRowTarget) removeRow(removeRowTarget);
                    setRemoveRowTarget(null);
                }}
            />
        </>
    );
});

export default WorkspaceView;
