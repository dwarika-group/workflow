import { forwardRef, useCallback, useEffect, useImperativeHandle, useMemo, useRef, useState } from 'react';
import type { CSSProperties, ReactNode, WheelEvent } from 'react';
import { Avatar, Box, Tab, Tabs, Typography } from '@mui/material';
import { Virtuoso } from 'react-virtuoso';
import { useIsDesktop } from 'hooks/useResponsive';
import MoreVertIcon from '@mui/icons-material/MoreVertTwoTone';
import TimelineIcon from '@mui/icons-material/TimelineTwoTone';
import FullscreenIcon from '@mui/icons-material/FullscreenTwoTone';
import FullscreenExitIcon from '@mui/icons-material/FullscreenExitTwoTone';
import { ContentCard, OptionMenu, TooltipButton } from 'components';
import { timelineDragScrollSx, useTimelineDragScroll } from './useTimelineDragScroll';
import { useTimelineScrollSync } from './useTimelineScrollSync';
import { setChainlistSlot } from 'features/chainlists/shared/utility/slots';
import { SPACING_UNIT_PX } from 'layouts/grid.model';
import type { OptionMenuItem } from 'components';
import { ConfirmDialog, DialogInstances, useDialog } from 'components';
import { FormSubmitDialog } from 'components/Dialog/FormSubmitDialog';
import { DRAWER_WIDTH } from 'layouts/MainDrawerLayout/MainDrawerLayout.model';
import ProjectTaskRow, { FutureCard } from './ProjectTaskRow';
import type { StepFormDialogTarget } from './ProjectTaskRow.types';
import { DialogListBinding, useBindDialogItems } from 'components/Dialog/itemBinding';
import { useOpenFormSubmit } from 'components/Dialog/FormSubmitDialog/FormSubmitProvider.context';
import ProgressiveRow from './ProgressiveRow';
import { isTemporaryRowId } from 'features/chainlists/shared/utility/removedRows';
import { RowGate } from './RowGate';
import { START_UNIT, rowUnitCount } from './ProgressiveRow.model';
import RowStartCard from './RowStartCard';
import TimelineStepHeader from './TimelineStepHeader';
import {
    CONNECTOR_WIDTH,
    ROW_PITCH,
    getCardWidth,
    getRowStartCardWidth,
    getRowsStartCardFieldsWidth,
    taskFilesPreviewKey,
    rowFilesPreviewKey,
} from './ProjectTaskRow.model';
import { getFormMenuItems } from './TimelineView.model';
import { useTimelineViewModel } from './TimelineView.viewmodel';
import type { TimelineSlotHandle, TimelineViewOwnProps, TaskRow } from './TimelineView.types';
import { APP_SPACING } from 'config/theme';

const TOP_PAD_PX = APP_SPACING.xs * SPACING_UNIT_PX;

const TimelineView = forwardRef<TimelineSlotHandle, TimelineViewOwnProps>(function TimelineView(
    {
        initialProjectId,
        slotIndex,
        position,
        projectHidden,
        canWrite,
        writeLocked: moduleWriteLocked,
        currentEmployeeId,
        pendingIds,
        projects,
        blueprints,
        filters,
        onCloseProject,
        onTimelineUnavailable,
        onStateChange,
        onSelectProject,
    },
    ref,
) {
    const isDesktop = useIsDesktop();
    const vm = useTimelineViewModel({
        initialProjectId,
        pendingIds,
        projects,
        blueprints,
        filters,
        currentEmployeeId,
        onTimelineUnavailable: (projectId) => onTimelineUnavailable(slotIndex, projectId),
    });
    const {
        selectTimeline,
        clearSelectedProject,
        selectedProjectId,
        selectedBlueprintId,
        selectBlueprintTab,
        connectedBlueprints,
        selectedProject,
        steps,
        rows,
        rowsLoaded,
        rowsHasNextPage,
        pendingRowIds,
        pendingDoerChoiceIds,
        loadMoreRows,
        prepareRowPreview,
        restoreFormSubmit,
        resolvePoint,
        chooseDoer,
        uploadTaskFiles,
        saveRemarks,
        removeRow,
        deleteTaskAttachment,
        deleteFormPhoto,
        searchRows,
        getLinkProgress,
        getLinkNodeCount,
        getLinkFormData,
        hasWriteAccess,
        formSubmitDialog,
        openFormSubmitDialog,
    } = vm;

    const pipelineWriteLocked =
        (!!selectedProject && !!pendingIds?.has(selectedProject.id)) ||
        (!!selectedBlueprintId && !!pendingIds?.has(selectedBlueprintId));
    const writeLocked = moduleWriteLocked || pipelineWriteLocked;

    useImperativeHandle(ref, () => ({ selectTimeline, searchRows, clearSelectedProject }), [
        selectTimeline,
        searchRows,
        clearSelectedProject,
    ]);

    const onStateChangeRef = useRef(onStateChange);
    useEffect(() => {
        onStateChangeRef.current = onStateChange;
    }, [onStateChange]);
    useEffect(() => {
        onStateChangeRef.current(slotIndex, { selectedProjectId, selectedProject, rows, steps });
    }, [slotIndex, selectedProjectId, selectedProject, rows, steps]);

    const {
        headerScrollRef,
        rowStartScrollerRef,
        rowsScrollerRef,
        isScrolledHorizontally,
        autoCollapse,
        setAutoCollapse,
        handleHeaderScroll,
    } = useTimelineScrollSync(selectedProject, selectedBlueprintId);
    const fetchingMoreRowsRef = useRef(false);
    const handleRowsEndReached = useCallback(() => {
        if (!rowsHasNextPage || fetchingMoreRowsRef.current) return;
        fetchingMoreRowsRef.current = true;
        Promise.resolve(loadMoreRows()).finally(() => {
            fetchingMoreRowsRef.current = false;
        });
    }, [rowsHasNextPage, loadMoreRows]);
    const openFormSubmit = useOpenFormSubmit();
    const bindItem = useBindDialogItems(
        selectedProject && !projectHidden
            ? rows.flatMap((row) => [
                  rowFilesPreviewKey(row.id),
                  ...row.points
                      .filter((point) => steps.some((step) => step.id === point.step_id))
                      .map((point) => taskFilesPreviewKey(point.id)),
              ])
            : [],
    );
    const openStepForm = useCallback(
        ({ label, pointId, ...target }: StepFormDialogTarget) =>
            openFormSubmit({ ...target, title: label, itemBinding: bindItem(taskFilesPreviewKey(pointId)) }),
        [bindItem, openFormSubmit],
    );
    const [formMenuAnchor, setFormMenuAnchor] = useState<HTMLElement | null>(null);
    const removeRowConfirm = useDialog<string>();

    useEffect(() => {
        if (!currentEmployeeId || !selectedProject || !selectedBlueprintId) return;
        setChainlistSlot(currentEmployeeId, position, selectedProject.id);
        return () => setChainlistSlot(currentEmployeeId, position, null);
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [currentEmployeeId, selectedProject?.id, selectedBlueprintId, position]);

    const handleRequestRemoveRow = useCallback((rowId: string) => removeRowConfirm.open(rowId), [removeRowConfirm]);

    const stepsContentWidth = useMemo(
        () =>
            steps.reduce((sum, step) => sum + getCardWidth(step), 0) + Math.max(0, steps.length - 1) * CONNECTOR_WIDTH,
        [steps],
    );
    const startCardFieldsWidth = useMemo(() => getRowsStartCardFieldsWidth(rows), [rows]);
    const rowStartCardWidth = useMemo(
        () => getRowStartCardWidth(startCardFieldsWidth, canWrite),
        [startCardFieldsWidth, canWrite],
    );
    const collapsedForNoRows = rowsLoaded && rows.length === 0;
    const leftColumnWidth = useMemo(
        () => (!isDesktop || isScrolledHorizontally || collapsedForNoRows ? DRAWER_WIDTH : rowStartCardWidth),
        [isDesktop, isScrolledHorizontally, collapsedForNoRows, rowStartCardWidth],
    );

    const computeItemKey = useCallback((_index: number, row: TaskRow) => row.id, []);
    const rowUnits = rowUnitCount(steps.length);

    const rowStartItemContent = useCallback(
        (index: number, row: TaskRow) => (
            <DialogListBinding.Provider value={bindItem}>
                <Box sx={{ pb: APP_SPACING.xs }}>
                    <ProgressiveRow rowKey={row.id} index={index} total={rowUnits}>
                        <RowGate unit={START_UNIT} fallback={<FutureCard cardWidth="100%" />}>
                            <RowStartCard
                                projectId={selectedProjectId!}
                                blueprintId={selectedBlueprintId ?? ''}
                                row_id={row.id}
                                serial_number={row.serial_number}
                                fields={row.form_data}
                                fieldsWidth={startCardFieldsWidth}
                                created_at={row.created_at}
                                onDeleteFormPhoto={canWrite ? deleteFormPhoto : undefined}
                                onRemoveRow={canWrite ? handleRequestRemoveRow : undefined}
                                writeDisabled={
                                    writeLocked ||
                                    pendingRowIds.has(row.id) ||
                                    pendingIds?.has(row.id) ||
                                    isTemporaryRowId(row.id)
                                }
                            />
                        </RowGate>
                    </ProgressiveRow>
                </Box>
            </DialogListBinding.Provider>
        ),
        [
            bindItem,
            selectedProjectId,
            selectedBlueprintId,
            startCardFieldsWidth,
            canWrite,
            deleteFormPhoto,
            handleRequestRemoveRow,
            writeLocked,
            pendingRowIds,
            pendingIds,
            rowUnits,
        ],
    );

    const rowsItemContent = useCallback(
        (index: number, row: TaskRow) => (
            <DialogListBinding.Provider value={bindItem}>
                <Box sx={{ pb: APP_SPACING.xs }}>
                    <ProgressiveRow rowKey={row.id} index={index} total={rowUnits}>
                        <ProjectTaskRow
                            projectId={selectedProjectId!}
                            row={row}
                            steps={steps}
                            canWrite={canWrite}
                            writeDisabled={writeLocked || isTemporaryRowId(row.id)}
                            currentEmployeeId={currentEmployeeId}
                            pendingIds={pendingIds}
                            pendingDoerChoiceIds={pendingDoerChoiceIds}
                            onResolve={resolvePoint}
                            onChooseDoer={chooseDoer}
                            onUploadFiles={uploadTaskFiles}
                            onDeleteAttachment={deleteTaskAttachment}
                            onSaveRemarks={saveRemarks}
                            onOpenForm={openStepForm}
                            getLinkProgress={getLinkProgress}
                            getLinkNodeCount={getLinkNodeCount}
                            getLinkFormData={getLinkFormData}
                        />
                    </ProgressiveRow>
                </Box>
            </DialogListBinding.Provider>
        ),
        [
            bindItem,
            selectedProjectId,
            steps,
            rowUnits,
            canWrite,
            writeLocked,
            currentEmployeeId,
            pendingIds,
            pendingDoerChoiceIds,
            resolvePoint,
            chooseDoer,
            uploadTaskFiles,
            deleteTaskAttachment,
            saveRemarks,
            openStepForm,
            getLinkProgress,
            getLinkNodeCount,
            getLinkFormData,
        ],
    );

    const rowStartList = useMemo(() => {
        const ListImpl = forwardRef<HTMLDivElement, { style?: CSSProperties; children?: ReactNode }>(
            ({ style, children, ...rest }, ref) => {
                const basePt = typeof style?.paddingTop === 'number' ? style.paddingTop : 0;
                return (
                    <div
                        ref={ref}
                        style={{ ...style, paddingTop: basePt + TOP_PAD_PX, paddingInline: TOP_PAD_PX }}
                        {...rest}
                    >
                        {children}
                    </div>
                );
            },
        );
        ListImpl.displayName = 'TimelineRowStartList';
        return ListImpl;
    }, []);

    const rowsList = useMemo(() => {
        const ListImpl = forwardRef<HTMLDivElement, { style?: CSSProperties; children?: ReactNode }>(
            ({ style, children, ...rest }, ref) => {
                const basePt = typeof style?.paddingTop === 'number' ? style.paddingTop : 0;
                return (
                    <div
                        ref={ref}
                        style={{
                            ...style,
                            paddingTop: basePt + TOP_PAD_PX,
                            paddingLeft: TOP_PAD_PX,
                            paddingRight: TOP_PAD_PX,
                            width: stepsContentWidth + TOP_PAD_PX * 2,
                        }}
                        {...rest}
                    >
                        {children}
                    </div>
                );
            },
        );
        ListImpl.displayName = 'TimelineRowsList';
        return ListImpl;
    }, [stepsContentWidth]);

    const headerDrag = useTimelineDragScroll('x');
    const rowStartDrag = useTimelineDragScroll('y');
    const rowsDrag = useTimelineDragScroll('both');

    if (!selectedProject) return null;

    const handleHeaderWheel = (e: WheelEvent<HTMLDivElement>) => {
        if (e.deltaY === 0) return;
        e.currentTarget.scrollLeft += e.deltaY;
    };

    const handleTabsWheel = (e: WheelEvent<HTMLDivElement>) => {
        if (e.deltaY === 0) return;
        const scroller = e.currentTarget.querySelector<HTMLDivElement>('.MuiTabs-scroller');
        if (scroller) scroller.scrollLeft += e.deltaY;
    };

    const isPrimaryTimeline = selectedBlueprintId === selectedProject.blueprint.id;
    const isFamilyDoer = connectedBlueprints.some(({ steps }) =>
        steps.some(({ doer_ids }) => doer_ids?.includes(currentEmployeeId ?? '')),
    );
    const canUseFormMenu =
        (hasWriteAccess || isFamilyDoer) &&
        (isPrimaryTimeline ||
            connectedBlueprints.some((b) =>
                b.steps.some(
                    (s) =>
                        s.type === 'LINK' && s.link_blueprint?.id === selectedBlueprintId && s.setting_independent_form,
                ),
            ));
    const formMenuItems = getFormMenuItems({
        canUseFormMenu,
        pending:
            pipelineWriteLocked ||
            Boolean(
                selectedProjectId &&
                selectedBlueprintId &&
                pendingIds?.has(`${selectedProjectId}:${selectedBlueprintId}`),
            ),
    });

    const handleFormMenuClick = (item: OptionMenuItem) => {
        if (formMenuItems.length === 0) return;
        setFormMenuAnchor(null);
        if (item.id === 'select-project') {
            onSelectProject(slotIndex, selectedProject?.id);
        } else if (item.id === 'form-submit' && !pipelineWriteLocked) {
            openFormSubmitDialog(selectedProject.id, selectedBlueprintId ?? selectedProject.blueprint.id);
        } else if (item.id === 'close-project') {
            onCloseProject();
        }
    };

    return (
        <Box
            sx={{
                display: 'flex',
                flexDirection: 'column',
                height: '100%',
                p: APP_SPACING,
            }}
        >
            <Box sx={{ flex: 1, minHeight: 0, display: 'flex', flexDirection: 'column', gap: APP_SPACING }}>
                <Box sx={{ flexShrink: 0, display: 'flex', gap: APP_SPACING }}>
                    <ContentCard
                        width="auto"
                        height="auto"
                        sx={{
                            flexShrink: 0,
                            width: (theme) => `calc(${leftColumnWidth}px + ${theme.spacing(3)})`,
                            transition: 'width 0.2s ease',
                            ...timelineDragScrollSx,
                        }}
                        contentSx={{
                            display: 'flex',
                            flexDirection: 'column',
                            gap: APP_SPACING,
                            height: '100%',
                            p: 0,
                            '&:last-child': { pb: 0 },
                        }}
                    >
                        <Box sx={{ display: 'flex', alignItems: 'center', gap: 1.5, px: 2, pt: 2 }}>
                            <Avatar
                                sx={{
                                    width: 36,
                                    height: 36,
                                    bgcolor: 'primary.main',
                                    color: 'primary.contrastText',
                                    flexShrink: 0,
                                }}
                            >
                                <TimelineIcon fontSize="small" />
                            </Avatar>
                            <Box sx={{ flex: 1, minWidth: 0 }}>
                                <Typography variant="body1" noWrap>
                                    {selectedProject.name}
                                </Typography>
                                <Typography variant="caption" component="p" noWrap sx={{ m: 0 }}>
                                    {connectedBlueprints.find((b) => b.id === selectedBlueprintId)?.name ??
                                        selectedProject.blueprint.name}
                                </Typography>
                            </Box>
                            <Box sx={{ display: 'flex', alignSelf: 'flex-start' }}>
                                {isDesktop && (
                                    <TooltipButton
                                        label={autoCollapse ? 'Expand' : 'Collapse'}
                                        aria-label="toggle auto collapse"
                                        color={autoCollapse ? 'primary' : 'default'}
                                        onClick={() => setAutoCollapse(!autoCollapse)}
                                    >
                                        {autoCollapse ? (
                                            <FullscreenIcon fontSize="inherit" />
                                        ) : (
                                            <FullscreenExitIcon fontSize="inherit" />
                                        )}
                                    </TooltipButton>
                                )}
                                <TooltipButton
                                    label="Options"
                                    aria-label="options"
                                    onClick={(e) => setFormMenuAnchor(e.currentTarget)}
                                    disabled={formMenuItems.length === 0}
                                >
                                    <MoreVertIcon fontSize="inherit" />
                                </TooltipButton>
                                <OptionMenu
                                    anchor={formMenuItems.length ? formMenuAnchor : null}
                                    setAnchor={setFormMenuAnchor}
                                    items={formMenuItems}
                                    onClick={handleFormMenuClick}
                                />
                            </Box>
                        </Box>
                        <Box sx={{ mt: 'auto' }}>
                            <Tabs
                                value={selectedBlueprintId ?? false}
                                onChange={(_, value) => selectBlueprintTab(value)}
                                onWheel={handleTabsWheel}
                                variant="scrollable"
                                scrollButtons={false}
                            >
                                {connectedBlueprints.map((blueprint) => (
                                    <Tab key={blueprint.id} value={blueprint.id} label={blueprint.name} />
                                ))}
                            </Tabs>
                        </Box>
                    </ContentCard>
                    <ContentCard
                        ref={headerScrollRef}
                        onScroll={handleHeaderScroll}
                        onWheel={handleHeaderWheel}
                        {...headerDrag}
                        width="auto"
                        height="auto"
                        sx={{
                            overflowX: 'auto',
                            overflowY: 'hidden',
                            flex: 1,
                            minWidth: 0,
                            ...timelineDragScrollSx,
                        }}
                        contentSx={{ width: 'fit-content', p: APP_SPACING, '&:last-child': { pb: APP_SPACING } }}
                    >
                        <Box sx={{ width: stepsContentWidth }}>
                            <TimelineStepHeader steps={steps} />
                        </Box>
                    </ContentCard>
                </Box>
                <Box sx={{ flex: 1, minHeight: 0, display: 'flex', gap: APP_SPACING }}>
                    <ContentCard
                        width="auto"
                        height="auto"
                        sx={{
                            flexShrink: 0,
                            width: (theme) => `calc(${leftColumnWidth}px + ${theme.spacing(3)})`,
                            transition: 'width 0.2s ease',
                            ...timelineDragScrollSx,
                        }}
                        contentSx={{
                            display: 'flex',
                            flexDirection: 'column',
                            height: '100%',
                            p: 0,
                            '&:last-child': { pb: 0 },
                        }}
                    >
                        <Virtuoso
                            {...rowStartDrag}
                            scrollerRef={rowStartScrollerRef}
                            style={{ height: '100%' }}
                            data={rows}
                            computeItemKey={computeItemKey}
                            fixedItemHeight={ROW_PITCH}
                            components={{ List: rowStartList }}
                            itemContent={rowStartItemContent}
                        />
                    </ContentCard>
                    <ContentCard
                        width="auto"
                        height="auto"
                        sx={{ flex: 1, minWidth: 0, ...timelineDragScrollSx }}
                        contentSx={{
                            display: 'flex',
                            flexDirection: 'column',
                            height: '100%',
                            p: 0,
                            '&:last-child': { pb: 0 },
                        }}
                    >
                        <Virtuoso
                            {...rowsDrag}
                            scrollerRef={rowsScrollerRef}
                            style={{ height: '100%' }}
                            data={rows}
                            computeItemKey={computeItemKey}
                            fixedItemHeight={ROW_PITCH}
                            endReached={handleRowsEndReached}
                            components={{ List: rowsList }}
                            itemContent={rowsItemContent}
                        />
                    </ContentCard>
                </Box>
            </Box>
            <DialogInstances of={formSubmitDialog}>
                {(instance, { isOpen, close }) => (
                    <FormSubmitDialog
                        isOpen={isOpen && !projectHidden}
                        projectId={instance.projectId}
                        blueprintId={instance.blueprintId}
                        initialData={instance.initialData}
                        initialFiles={instance.initialFiles}
                        preparePreview={prepareRowPreview}
                        queueOnOffline
                        onRestore={(data, files) =>
                            restoreFormSubmit(instance.projectId, instance.blueprintId, data, files)
                        }
                        onCancel={close}
                    />
                )}
            </DialogInstances>
            <DialogInstances of={removeRowConfirm}>
                {(rowId, { isOpen, close }) => (
                    <ConfirmDialog
                        isOpen={isOpen}
                        itemPresent={rows.some(({ id }) => id === rowId)}
                        description="Do you really want to remove this entry?"
                        onCancel={close}
                        onConfirm={() => {
                            removeRow(rowId);
                            close();
                        }}
                    />
                )}
            </DialogInstances>
        </Box>
    );
});

export default TimelineView;
