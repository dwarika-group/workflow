import Box from '@mui/material/Box';
import { DialogInstances } from 'components';
import { PageLayout } from 'layouts/PageLayout';
import EmptyVector from 'features/chainlists/shared/vector/EmptyVector';
import { TimelineDialog } from 'features/chainlists/timeline/dialog';
import { TimelineView } from 'features/chainlists/timeline/series';
import { useSelectableText } from 'hooks/useSelectableText';
import { WorkspaceView } from 'features/chainlists/workspace/series';
import { useChainlistsLayoutViewModel } from './ChainlistsLayout.viewmodel';
import FormsView from 'features/chainlists/forms/series/FormsView';
import { isTimelineTabId } from './ChainlistsLayout.model';

const chainlistSlotSx = (visible: boolean) => ({
    display: visible ? 'flex' : 'none',
    flex: 1,
    height: '100%',
    minHeight: 0,
    flexDirection: 'column' as const,
});

export default function ChainlistsLayout() {
    const {
        canWrite,
        writeLocked,
        currentEmployeeId,
        tab,
        setTab,
        handleSelectTimeline,
        handleCloseTimeline,
        handleTimelineUnavailable,
        tabsWithBadges,
        handleFabClick,
        selectProjectDialog,
        handleSelectProject,
        noBlueprints,
        visibleProjects,
        timelineDialogProjects,
        projects,
        forms,
        formsShowing,
        blueprints,
        hasFreshBlueprints,
        filters,
        pendingIds,
        slotOrder,
        getInitialProjectId,
        consumedInitialSlotsRef,
        hiddenSlots,
        currentTimelineSlotIndex,
        currentTimelineState,
        timelineHandleRefs,
        handleSlotStateChange,
        workspaceState,
        workspaceHandleRef,
        handleWorkspaceStateChange,
    } = useChainlistsLayoutViewModel();

    const isTimelineTab = isTimelineTabId(tab);
    useSelectableText(true);
    const noProjectSelected =
        isTimelineTab && !noBlueprints && visibleProjects.length > 0 && !currentTimelineState?.selectedProject;
    const workspaceTaskCount = workspaceState?.tasks.length ?? 0;
    const showPlaceholder = isTimelineTab
        ? noBlueprints || visibleProjects.length === 0 || noProjectSelected
        : formsShowing
          ? forms.items.length === 0
          : workspaceTaskCount === 0;
    const emptyDescription = isTimelineTab
        ? 'Tap + to select a project'
        : formsShowing
          ? 'Forms will appear here'
          : 'Pending tasks will appear here';

    return (
        <PageLayout
            placeholder={{
                show: showPlaceholder,
                vector: <EmptyVector />,
                title: 'Nothing here yet',
                readModeDescription: emptyDescription,
                writeModeDescription: emptyDescription,
                canWrite,
            }}
            nav={{ tabs: tabsWithBadges, value: tab, onChange: setTab }}
            disableScroll
            fab={{
                show: isTimelineTab && !currentTimelineState?.selectedProject,
                tooltip: 'Select project',
                onClick: handleFabClick,
            }}
            overlay={
                <>
                    <DialogInstances of={selectProjectDialog}>
                        {(instance, { isOpen, close }) => (
                            <TimelineDialog
                                isOpen={isOpen}
                                projects={timelineDialogProjects}
                                pendingIds={pendingIds}
                                initialProjectId={instance.initialProjectId}
                                onSave={({ project_id }) => {
                                    close();
                                    handleSelectTimeline(project_id, instance.slotIndex);
                                }}
                                onCancel={close}
                            />
                        )}
                    </DialogInstances>
                </>
            }
        >
            {slotOrder.map((slotIndex, i) => (
                <Box key={slotIndex} sx={chainlistSlotSx(isTimelineTab && slotIndex === currentTimelineSlotIndex)}>
                    <TimelineView
                        ref={(handle) => {
                            timelineHandleRefs.current[slotIndex] = handle;
                            if (handle) consumedInitialSlotsRef.current.add(slotIndex);
                        }}
                        initialProjectId={getInitialProjectId(slotIndex)}
                        slotIndex={slotIndex}
                        position={i}
                        projectHidden={hiddenSlots.has(slotIndex)}
                        canWrite={canWrite}
                        writeLocked={writeLocked}
                        currentEmployeeId={currentEmployeeId}
                        pendingIds={pendingIds}
                        projects={projects}
                        blueprints={blueprints}
                        filters={filters}
                        onCloseProject={handleCloseTimeline}
                        onTimelineUnavailable={handleTimelineUnavailable}
                        onStateChange={handleSlotStateChange}
                        onSelectProject={handleSelectProject}
                    />
                </Box>
            ))}
            {formsShowing && (
                <Box sx={chainlistSlotSx(true)}>
                    <FormsView vm={forms} pendingIds={pendingIds} />
                </Box>
            )}
            <Box sx={chainlistSlotSx(!isTimelineTab && !formsShowing)}>
                <WorkspaceView
                    ref={workspaceHandleRef}
                    canWrite={canWrite}
                    writeLocked={writeLocked}
                    projects={projects}
                    pendingIds={pendingIds}
                    blueprints={blueprints}
                    hasFreshBlueprints={hasFreshBlueprints}
                    filters={filters}
                    onStateChange={handleWorkspaceStateChange}
                />
            </Box>
        </PageLayout>
    );
}
