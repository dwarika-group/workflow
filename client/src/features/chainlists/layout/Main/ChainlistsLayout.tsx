import Box from '@mui/material/Box';
import { PageLayout } from 'layouts/PageLayout';
import EmptyVector from 'features/chainlists/shared/vector/EmptyVector';
import { TimelineDialog } from 'features/chainlists/timeline/dialog';
import { WorkspaceDialog } from 'features/chainlists/workspace/dialog';
import { TimelineView } from 'features/chainlists/timeline/series';
import { useSelectableText } from 'hooks/useSelectableText';
import { WorkspaceView } from 'features/chainlists/workspace/series';
import { useChainlistsLayoutViewModel } from './ChainlistsLayout.viewmodel';
import { WORKSPACE_TAB_ID } from './ChainlistsLayout.model';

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
        noBlueprints,
        visibleProjects,
        timelineDialogProjects,
        blueprintOptions,
        projects,
        setProjects,
        blueprints,
        hasFreshBlueprints,
        filters,
        pendingIds,
        slotOrder,
        getInitialProjectId,
        consumedInitialSlotsRef,
        timelinePosition,
        currentTimelineSlotIndex,
        currentTimelineState,
        timelineHandleRefs,
        handleSlotStateChange,
        workspaceState,
        workspaceHandleRef,
        handleWorkspaceStateChange,
    } = useChainlistsLayoutViewModel();

    const isTimelineTab = tab !== WORKSPACE_TAB_ID;
    useSelectableText(true);
    const noProjectSelected =
        isTimelineTab && !noBlueprints && visibleProjects.length > 0 && !currentTimelineState?.selectedProject;
    const noBlueprintSelected = !isTimelineTab && blueprintOptions.length > 0 && !workspaceState?.selectedBlueprint;
    const workspaceTaskCount = workspaceState?.tasks.length ?? 0;
    const showPlaceholder = isTimelineTab
        ? noBlueprints || visibleProjects.length === 0 || noProjectSelected
        : blueprintOptions.length === 0 || noBlueprintSelected || workspaceTaskCount === 0;
    const workspaceEmptyDescription =
        noBlueprintSelected || blueprintOptions.length === 0
            ? 'Tap + to select a blueprint'
            : 'No pending tasks for this blueprint';

    return (
        <PageLayout
            placeholder={{
                show: showPlaceholder,
                vector: <EmptyVector />,
                title: 'Nothing here yet',
                readModeDescription: isTimelineTab ? 'Tap + to select a project' : workspaceEmptyDescription,
                writeModeDescription: isTimelineTab ? 'Tap + to select a project' : workspaceEmptyDescription,
                canWrite,
            }}
            nav={{ tabs: tabsWithBadges, value: tab, onChange: setTab }}
            disableScroll
            fab={{
                show: isTimelineTab ? !currentTimelineState?.selectedProject : true,
                tooltip: isTimelineTab ? 'Select project' : 'Select blueprint',
                onClick: handleFabClick,
            }}
            overlay={
                <>
                    <TimelineDialog
                        isOpen={currentTimelineState?.dialogOpen ?? false}
                        projects={timelineDialogProjects}
                        pendingIds={pendingIds}
                        initialProjectId={currentTimelineState?.selectedProject?.id}
                        onSave={({ project_id }) => handleSelectTimeline(project_id)}
                        onCancel={() =>
                            currentTimelineSlotIndex !== undefined &&
                            timelineHandleRefs.current[currentTimelineSlotIndex]?.closeDialog()
                        }
                    />
                    <WorkspaceDialog
                        isOpen={workspaceState?.dialogOpen ?? false}
                        blueprints={blueprintOptions}
                        pendingIds={pendingIds}
                        initialBlueprintId={workspaceState?.selectedBlueprint?.id}
                        onSave={({ blueprint_id }) => workspaceHandleRef.current?.selectBlueprint(blueprint_id)}
                        onCancel={() => workspaceHandleRef.current?.closeDialog()}
                    />
                </>
            }
        >
            {slotOrder.map((slotIndex, i) => (
                <Box key={slotIndex} sx={chainlistSlotSx(isTimelineTab && i === timelinePosition)}>
                    <TimelineView
                        ref={(handle) => {
                            timelineHandleRefs.current[slotIndex] = handle;
                            if (handle) consumedInitialSlotsRef.current.add(slotIndex);
                        }}
                        initialProjectId={getInitialProjectId(slotIndex)}
                        slotIndex={slotIndex}
                        position={i}
                        canWrite={canWrite}
                        writeLocked={writeLocked}
                        currentEmployeeId={currentEmployeeId}
                        pendingIds={pendingIds}
                        projects={projects}
                        setProjects={setProjects}
                        blueprints={blueprints}
                        filters={filters}
                        onCloseProject={handleCloseTimeline}
                        onTimelineUnavailable={handleTimelineUnavailable}
                        onStateChange={handleSlotStateChange}
                    />
                </Box>
            ))}
            <Box sx={chainlistSlotSx(!isTimelineTab)}>
                <WorkspaceView
                    ref={workspaceHandleRef}
                    canWrite={canWrite}
                    writeLocked={writeLocked}
                    projects={projects}
                    pendingIds={pendingIds}
                    blueprintOptions={blueprintOptions}
                    blueprints={blueprints}
                    hasFreshBlueprints={hasFreshBlueprints}
                    filters={filters}
                    onStateChange={handleWorkspaceStateChange}
                />
            </Box>
        </PageLayout>
    );
}
