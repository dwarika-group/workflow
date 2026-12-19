import { DialogInstances } from 'components';
import { DialogItemScope } from 'components/Dialog/DialogItemScope';
import { hasDialogItem } from 'components/Dialog/itemBinding';
import { PageLayout } from 'layouts/PageLayout';
import EmptyVector from 'features/pipelines/shared/vector/EmptyVector';
import { BlueprintDialog } from 'features/pipelines/blueprints/dialog/Blueprint';
import { FormDesignerDialog } from 'features/pipelines/blueprints/dialog/Form';
import { StepDialog } from 'features/pipelines/blueprints/dialog/Step';
import { LinkStepDialog } from 'features/pipelines/blueprints/dialog/LinkStep';
import { BlueprintItemRecord } from 'features/pipelines/blueprints/record';
import { ProjectDialog } from 'features/pipelines/projects/dialog/Project';
import { ModifyProjectDialog } from 'features/pipelines/projects/dialog/ModifyProject';
import ProjectFormSettings from 'features/pipelines/projects/dialog/FormSettings/ProjectFormSettings';
import { useProjectFormSettings } from 'features/pipelines/projects/dialog/FormSettings/ProjectFormSettings.viewmodel';
import { ProjectItemRecord } from 'features/pipelines/projects/record';
import { RepeatingDialog } from 'features/pipelines/repeating/dialog/Repeating';
import { RepeatingItemRecord } from 'features/pipelines/repeating/record';
import { MAX_BLUEPRINTS, TABS } from './PipelinesLayout.model';
import { usePipelinesLayoutViewModel } from './PipelinesLayout.viewmodel';

export default function PipelinesLayout() {
    const {
        canWrite,
        writeLocked,
        tab,
        setTab,
        pendingIds,
        pendingFormIds,
        pendingProjectBlueprintIds,
        blueprintDialog,
        blueprintDialogDataOf,
        handleFabClick,
        handleFabLongPress,
        importFileInputRef,
        handleImportFileChange,
        handleSaveBlueprint,
        handleRemoveBlueprint,
        handleExportBlueprint,
        openModifyBlueprint,
        formDialog,
        formDialogPropsOf,
        stepDialog,
        stepDialogPropsOf,
        linkStepDialog,
        linkStepDialogPropsOf,
        projectDialog,
        modifyProjectDialog,
        modifyProjectDialogDataOf,
        repeatingDialog,
        repeatingViewRecordOf,
        openModifyForm,
        handleSaveForm,
        openAddStep,
        openModifyStep,
        openPreviewStep,
        handleSaveStep,
        handleRemoveStep,
        handleSwapSteps,
        handleMoveSteps,
        openAddLinkStep,
        handleSaveLinkStep,
        projectBlueprintOptions,
        blueprints,
        currentBlueprints,
        currentBlueprintsHasNext,
        currentLoadMoreBlueprints,
        visibleProjects,
        currentProjects,
        currentProjectsHasNext,
        currentLoadMoreProjects,
        handleSaveProject,
        handleRemoveProject,
        openModifyProject,
        handleModifyProject,
        currentRepeating,
        currentRepeatingHasNext,
        currentLoadMoreRepeating,
        openPreviewRepeating,
        handleSaveRepeating,
        handleDiscontinueRepeating,
    } = usePipelinesLayoutViewModel();

    const formSettings = useProjectFormSettings(canWrite, writeLocked);
    const activeTabConfig = TABS.find((t) => t.id === tab)!;
    const showPlaceholder =
        tab === 'BLUEPRINTS'
            ? currentBlueprints.length === 0
            : tab === 'PROJECTS'
              ? currentProjects.length === 0
              : currentRepeating.length === 0;

    return (
        <PageLayout
            placeholder={{
                show: showPlaceholder,
                vector: <EmptyVector />,
                title: 'Nothing here yet',
                readModeDescription:
                    tab === 'REPEATING'
                        ? 'Repeating chaintasks will appear here'
                        : `${activeTabConfig.label} will appear here`,
                writeModeDescription:
                    tab === 'REPEATING'
                        ? 'Tap + to create a repeating chaintask'
                        : `Tap + to create a ${activeTabConfig.noun}`,
                canWrite,
            }}
            nav={{ tabs: TABS, value: tab, onChange: setTab }}
            fab={{
                show: canWrite && (tab !== 'BLUEPRINTS' || blueprints.length < MAX_BLUEPRINTS),
                disabled: writeLocked,
                tooltip: activeTabConfig.tooltip,
                onClick: handleFabClick,
                onLongPress: tab === 'BLUEPRINTS' ? handleFabLongPress : undefined,
            }}
            disableScroll
            overlay={
                <>
                    <input
                        ref={importFileInputRef}
                        type="file"
                        accept="application/json"
                        hidden
                        onChange={handleImportFileChange}
                    />
                    <DialogInstances of={blueprintDialog} live={blueprintDialogDataOf}>
                        {(instance, { isOpen, close, live }) => (
                            <DialogItemScope present={hasDialogItem(currentBlueprints, instance.blueprintId)}>
                                <BlueprintDialog
                                    isOpen={isOpen}
                                    formType={instance.blueprintId ? 'modify' : 'create'}
                                    forceEnable={instance.forceEnable}
                                    initialData={live}
                                    serverFieldErrors={instance.serverErrors}
                                    onSave={(payload) => handleSaveBlueprint(payload, instance, close)}
                                    onCancel={close}
                                />
                            </DialogItemScope>
                        )}
                    </DialogInstances>
                    <DialogInstances of={formDialog} live={formDialogPropsOf}>
                        {(instance, { isOpen, close, live }) => (
                            <DialogItemScope present={hasDialogItem(currentBlueprints, instance.blueprintId)}>
                                <FormDesignerDialog
                                    isOpen={isOpen}
                                    forceEnable={instance.forceEnable}
                                    {...live}
                                    onSave={(form) => handleSaveForm(form, instance, close)}
                                    onCancel={close}
                                />
                            </DialogItemScope>
                        )}
                    </DialogInstances>
                    <DialogInstances of={stepDialog} live={stepDialogPropsOf}>
                        {(instance, { isOpen, close, live }) => (
                            <DialogItemScope
                                present={currentBlueprints.some(
                                    (item) =>
                                        item.id === instance.blueprintId && hasDialogItem(item.steps, instance.stepId),
                                )}
                            >
                                <StepDialog
                                    isOpen={isOpen}
                                    mode={instance.mode}
                                    formType={instance.formType}
                                    forceEnable={instance.forceEnable}
                                    serverFieldErrors={instance.serverErrors}
                                    {...live}
                                    onSave={(payload) => handleSaveStep(payload, instance, close)}
                                    onCancel={close}
                                />
                            </DialogItemScope>
                        )}
                    </DialogInstances>
                    <DialogInstances of={linkStepDialog} live={linkStepDialogPropsOf}>
                        {(instance, { isOpen, close, live }) => (
                            <DialogItemScope
                                present={currentBlueprints.some(
                                    (item) =>
                                        item.id === instance.blueprintId && hasDialogItem(item.steps, instance.stepId),
                                )}
                            >
                                <LinkStepDialog
                                    isOpen={isOpen}
                                    mode={instance.mode}
                                    formType={instance.formType}
                                    forceEnable={instance.forceEnable}
                                    allBlueprints={blueprints}
                                    serverFieldErrors={instance.serverErrors}
                                    {...live}
                                    onSave={(payload) => handleSaveLinkStep(payload, instance, close)}
                                    onCancel={close}
                                />
                            </DialogItemScope>
                        )}
                    </DialogInstances>
                    <ProjectFormSettings
                        vm={formSettings}
                        canEdit={canWrite && !writeLocked}
                        projects={currentProjects}
                    />
                    <DialogInstances of={projectDialog}>
                        {(instance, { isOpen, close }) => (
                            <ProjectDialog
                                isOpen={isOpen}
                                blueprintOptions={projectBlueprintOptions}
                                initialCreateData={instance.initialCreateData}
                                serverFieldErrors={instance.serverErrors}
                                onSave={(payload) => handleSaveProject(payload, close)}
                                onCancel={close}
                            />
                        )}
                    </DialogInstances>
                    <DialogInstances of={modifyProjectDialog} live={modifyProjectDialogDataOf}>
                        {(instance, { isOpen, close, live }) => (
                            <DialogItemScope present={hasDialogItem(currentProjects, instance.projectId)}>
                                <ModifyProjectDialog
                                    isOpen={isOpen}
                                    forceEnable={instance.forceEnable}
                                    initialData={live}
                                    serverFieldErrors={instance.serverErrors}
                                    onSave={(payload) => handleModifyProject(payload, instance, close)}
                                    onCancel={close}
                                />
                            </DialogItemScope>
                        )}
                    </DialogInstances>
                    <DialogInstances of={repeatingDialog} live={repeatingViewRecordOf}>
                        {(instance, { isOpen, close, live }) => (
                            <DialogItemScope present={hasDialogItem(currentRepeating, instance.repeatingId)}>
                                <RepeatingDialog
                                    isOpen={isOpen}
                                    mode={instance.mode}
                                    viewRecord={live}
                                    initialCreateData={instance.initialCreateData}
                                    projects={visibleProjects}
                                    serverFieldErrors={instance.serverErrors}
                                    onSave={(payload) => handleSaveRepeating(payload, close)}
                                    onCancel={close}
                                />
                            </DialogItemScope>
                        )}
                    </DialogInstances>
                </>
            }
        >
            {tab === 'BLUEPRINTS' && (
                <BlueprintItemRecord
                    items={currentBlueprints}
                    blueprints={blueprints}
                    hasNextPage={currentBlueprintsHasNext}
                    onLoadMore={currentLoadMoreBlueprints}
                    canWrite={canWrite}
                    onModify={openModifyBlueprint}
                    onModifyForm={openModifyForm}
                    onRemove={handleRemoveBlueprint}
                    onExport={handleExportBlueprint}
                    onAddStep={openAddStep}
                    onAddLinkStep={openAddLinkStep}
                    onModifyStep={openModifyStep}
                    onPreviewStep={openPreviewStep}
                    onRemoveStep={handleRemoveStep}
                    onSwapSteps={handleSwapSteps}
                    onMoveSteps={handleMoveSteps}
                    pendingIds={pendingIds}
                    pendingFormIds={pendingFormIds}
                    pendingProjectBlueprintIds={pendingProjectBlueprintIds}
                />
            )}
            {tab === 'PROJECTS' && (
                <ProjectItemRecord
                    items={currentProjects}
                    canWrite={canWrite}
                    onModify={openModifyProject}
                    onFormSettings={formSettings.start}
                    onRemove={handleRemoveProject}
                    hasNextPage={currentProjectsHasNext}
                    onReachedEnd={currentLoadMoreProjects}
                    pendingIds={new Set([...pendingIds, ...formSettings.pendingProjects])}
                />
            )}
            {tab === 'REPEATING' && (
                <RepeatingItemRecord
                    items={currentRepeating}
                    pendingIds={pendingIds}
                    canWrite={canWrite}
                    onPreview={openPreviewRepeating}
                    onDiscontinue={handleDiscontinueRepeating}
                    hasNextPage={currentRepeatingHasNext}
                    onReachedEnd={currentLoadMoreRepeating}
                />
            )}
        </PageLayout>
    );
}
