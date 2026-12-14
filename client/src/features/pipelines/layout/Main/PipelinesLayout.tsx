import { DialogItemScope } from 'components/Dialog/DialogItemScope';
import { hasDialogItem } from 'components/Dialog/itemBinding';
import { PageLayout } from 'layouts/PageLayout';
import EmptyVector from 'features/pipelines/shared/vector/EmptyVector';
import { BlueprintDialog } from 'features/pipelines/blueprints/dialog/Blueprint';
import { FormDesignerDialog } from 'features/pipelines/blueprints/dialog/Form';
import { StepDialog } from 'features/pipelines/blueprints/dialog/Step';
import { LinkStepDialog } from 'features/pipelines/blueprints/dialog/LinkStep';
import { BlueprintParentsDialog } from 'features/pipelines/blueprints/dialog/BlueprintParents';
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
        blueprintDialogOpen,
        modifyingBlueprintId,
        modifyingFormBlueprintId,
        modifyingProjectId,
        stepDialogContext,
        linkStepDialogContext,
        repeatingPreviewId,
        previewBlueprintId,
        setBlueprintDialogOpen,
        blueprintDialogData,
        blueprintDialogServerErrors,
        blueprintDialogFormType,
        blueprintDialogForceEnable,
        handleFabClick,
        handleFabLongPress,
        importFileInputRef,
        handleImportFileChange,
        handleSaveBlueprint,
        handleRemoveBlueprint,
        handleExportBlueprint,
        openModifyBlueprint,
        formDialogOpen,
        formDialogForceEnable,
        setFormDialogOpen,
        formDialogData,
        formDialogRequiresDuration,
        formDialogRequiresSerial,
        formDialogReservedLabels,
        openModifyForm,
        handleSaveForm,
        stepDialogOpen,
        setStepDialogOpen,
        stepDialogMode,
        stepDialogFormType,
        stepDialogForceEnable,
        stepDialogData,
        stepViewRecord,
        stepDialogAllSteps,
        stepDialogCurrentStepId,
        stepDialogIsFirstStep,
        stepDialogNumber,
        stepDialogServerErrors,
        openAddStep,
        openModifyStep,
        openPreviewStep,
        handleSaveStep,
        handleRemoveStep,
        handleSwapSteps,
        handleMoveSteps,
        linkStepDialogOpen,
        setLinkStepDialogOpen,
        linkStepDialogMode,
        linkStepDialogFormType,
        linkStepDialogForceEnable,
        linkStepDialogData,
        linkStepViewRecord,
        linkStepDialogNumber,
        linkStepDialogServerErrors,
        openAddLinkStep,
        handleSaveLinkStep,
        linkStepBlueprintOptions,
        linkStepHostBlueprintId,
        projectBlueprintOptions,
        blueprints,
        currentBlueprints,
        currentBlueprintsHasNext,
        currentLoadMoreBlueprints,
        visibleProjects,
        currentProjects,
        currentProjectsHasNext,
        currentLoadMoreProjects,
        projectDialogOpen,
        setProjectDialogOpen,
        projectDialogServerErrors,
        projectDialogCreateData,
        handleSaveProject,
        handleRemoveProject,
        openModifyProject,
        modifyProjectDialogOpen,
        setModifyProjectDialogOpen,
        modifyProjectDialogData,
        modifyProjectDialogForceEnable,
        modifyProjectDialogServerErrors,
        handleModifyProject,
        currentRepeating,
        currentRepeatingHasNext,
        currentLoadMoreRepeating,
        repeatingDialogOpen,
        setRepeatingDialogOpen,
        repeatingDialogMode,
        repeatingViewRecord,
        repeatingDialogCreateData,
        repeatingDialogServerErrors,
        openPreviewRepeating,
        handleSaveRepeating,
        handleDiscontinueRepeating,
        previewDialogOpen,
        setPreviewDialogOpen,
        previewDialogTitle,
        previewDialogItems,
        openPreviewParents,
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
                    <DialogItemScope present={hasDialogItem(currentBlueprints, modifyingBlueprintId)}>
                        <BlueprintDialog
                            isOpen={blueprintDialogOpen}
                            formType={blueprintDialogFormType}
                            forceEnable={blueprintDialogForceEnable}
                            initialData={blueprintDialogData}
                            serverFieldErrors={blueprintDialogServerErrors}
                            onSave={handleSaveBlueprint}
                            onCancel={() => setBlueprintDialogOpen(false)}
                        />
                    </DialogItemScope>
                    <DialogItemScope present={hasDialogItem(currentBlueprints, modifyingFormBlueprintId)}>
                        <FormDesignerDialog
                            isOpen={formDialogOpen}
                            forceEnable={formDialogForceEnable}
                            initialForm={formDialogData}
                            requiresDuration={formDialogRequiresDuration}
                            requiresSerial={formDialogRequiresSerial}
                            reservedLabels={formDialogReservedLabels}
                            onSave={handleSaveForm}
                            onCancel={() => setFormDialogOpen(false)}
                        />
                    </DialogItemScope>
                    <DialogItemScope
                        present={
                            stepDialogContext === null ||
                            currentBlueprints.some(
                                (item) =>
                                    item.id === stepDialogContext.blueprintId &&
                                    hasDialogItem(item.steps, stepDialogContext.stepId),
                            )
                        }
                    >
                        <StepDialog
                            isOpen={stepDialogOpen}
                            mode={stepDialogMode}
                            formType={stepDialogFormType}
                            forceEnable={stepDialogForceEnable}
                            viewRecord={stepViewRecord}
                            initialData={stepDialogData}
                            isFirstStep={stepDialogIsFirstStep}
                            allSteps={stepDialogAllSteps}
                            currentStepId={stepDialogCurrentStepId}
                            stepNumber={stepDialogNumber}
                            serverFieldErrors={stepDialogServerErrors}
                            onSave={handleSaveStep}
                            onCancel={() => setStepDialogOpen(false)}
                        />
                    </DialogItemScope>
                    <DialogItemScope
                        present={
                            linkStepDialogContext === null ||
                            currentBlueprints.some(
                                (item) =>
                                    item.id === linkStepDialogContext.blueprintId &&
                                    hasDialogItem(item.steps, linkStepDialogContext.stepId),
                            )
                        }
                    >
                        <LinkStepDialog
                            isOpen={linkStepDialogOpen}
                            mode={linkStepDialogMode}
                            formType={linkStepDialogFormType}
                            forceEnable={linkStepDialogForceEnable}
                            viewRecord={linkStepViewRecord}
                            blueprintOptions={linkStepBlueprintOptions}
                            hostBlueprintId={linkStepHostBlueprintId}
                            allBlueprints={blueprints}
                            initialData={linkStepDialogData}
                            stepNumber={linkStepDialogNumber}
                            serverFieldErrors={linkStepDialogServerErrors}
                            onSave={handleSaveLinkStep}
                            onCancel={() => setLinkStepDialogOpen(false)}
                        />
                    </DialogItemScope>
                    <DialogItemScope
                        present={currentProjects.some(
                            (item) =>
                                item.id === formSettings.projectId &&
                                item.forms?.some((form) => form.blueprint_id === formSettings.entry?.blueprint_id),
                        )}
                    >
                        <ProjectFormSettings vm={formSettings} canEdit={canWrite && !writeLocked} />
                        <ProjectDialog
                            isOpen={projectDialogOpen}
                            blueprintOptions={projectBlueprintOptions}
                            initialCreateData={projectDialogCreateData}
                            serverFieldErrors={projectDialogServerErrors}
                            onSave={handleSaveProject}
                            onCancel={() => setProjectDialogOpen(false)}
                        />
                    </DialogItemScope>
                    <DialogItemScope present={hasDialogItem(currentProjects, modifyingProjectId)}>
                        <ModifyProjectDialog
                            isOpen={modifyProjectDialogOpen}
                            forceEnable={modifyProjectDialogForceEnable}
                            initialData={modifyProjectDialogData}
                            serverFieldErrors={modifyProjectDialogServerErrors}
                            onSave={handleModifyProject}
                            onCancel={() => setModifyProjectDialogOpen(false)}
                        />
                    </DialogItemScope>
                    <DialogItemScope present={hasDialogItem(currentRepeating, repeatingPreviewId)}>
                        <RepeatingDialog
                            isOpen={repeatingDialogOpen}
                            mode={repeatingDialogMode}
                            viewRecord={repeatingViewRecord}
                            initialCreateData={repeatingDialogCreateData}
                            projects={visibleProjects}
                            serverFieldErrors={repeatingDialogServerErrors}
                            onSave={handleSaveRepeating}
                            onCancel={() => setRepeatingDialogOpen(false)}
                        />
                    </DialogItemScope>
                    <DialogItemScope present={hasDialogItem(currentBlueprints, previewBlueprintId)}>
                        <BlueprintParentsDialog
                            isOpen={previewDialogOpen}
                            title={previewDialogTitle}
                            items={previewDialogItems}
                            onClose={() => setPreviewDialogOpen(false)}
                        />
                    </DialogItemScope>
                </>
            }
        >
            {tab === 'BLUEPRINTS' && (
                <BlueprintItemRecord
                    items={currentBlueprints}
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
                    onPreview={openPreviewParents}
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
