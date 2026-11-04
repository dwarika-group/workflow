import { Fragment, memo, useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { AccordionDetails, Box, Button, Chip, Stack, Typography } from '@mui/material';
import { useIsCompactScreen } from 'hooks/useResponsive';
import MoreVertIcon from '@mui/icons-material/MoreVertTwoTone';
import AddIcon from '@mui/icons-material/AddTwoTone';
import { TooltipButton, StepNumberAvatar, DoersChip } from 'components';
import { useEmployeeContext } from 'providers/EmployeeProvider';
import { useModuleMode } from 'providers/AuthProvider';
import { useLongPressHandlers } from 'layouts/PageLayout';
import { spaceBetween, APP_SPACING } from 'config/theme';
import { formatDuration } from 'components/FormEngine/duration';
import { useBlueprintItemViewModel } from './BlueprintItem.viewmodel';
import { isTempId } from './BlueprintItem.model';
import type { BlueprintItemProps, PipelineStep } from './BlueprintItem.types';

type StepNode = { kind: 'step'; step: PipelineStep; index: number } | { kind: 'add' };

interface StepRow {
    left?: StepNode;
    right?: StepNode;
    connectorSide?: 'left' | 'right';
}

const buildRows = (nodes: StepNode[]): StepRow[] => {
    const rows: StepRow[] = [];
    const rowCount = Math.ceil(nodes.length / 2);
    for (let r = 0; r < rowCount; r++) {
        const reversed = r % 2 === 1;
        const a = nodes[r * 2];
        const b = nodes[r * 2 + 1];
        const left = reversed ? b : a;
        const right = reversed ? a : b;
        const connectorSide = r < rowCount - 1 ? (r % 2 === 0 ? 'right' : 'left') : undefined;
        rows.push({ left, right, connectorSide });
    }
    return rows;
};

const StepCard = memo(function StepCard({
    node,
    isMenuOpen,
    onMenuOpen,
    onAddStep,
    addLongPressProps,
    addDisabled,
    canWrite,
    isDragging,
    isDragOver,
    isInsertOver,
    isPending,
    onStepDragStart,
    onStepDragOver,
    onStepDragLeave,
    onStepDrop,
    onStepDragEnd,
}: {
    node: StepNode;
    isMenuOpen: boolean;
    onMenuOpen: (id: string, anchor: HTMLElement) => void;
    onAddStep: () => void;
    addLongPressProps?: ReturnType<ReturnType<typeof useLongPressHandlers>['longPress']>;
    addDisabled: boolean;
    canWrite: boolean;
    isDragging: boolean;
    isDragOver: boolean;
    isInsertOver: boolean;
    isPending: boolean;
    onStepDragStart: (id: string) => void;
    onStepDragOver: (id: string) => void;
    onStepDragLeave: (id: string) => void;
    onStepDrop: (id: string) => void;
    onStepDragEnd: () => void;
}) {
    const { getEmployeeById } = useEmployeeContext();

    if (node.kind === 'add') {
        const { sx: longPressSx, ...longPressHandlers } = addLongPressProps ?? {};
        return (
            <Box
                sx={{
                    border: '1px dashed',
                    borderColor: 'divider',
                    borderRadius: 1,
                    p: APP_SPACING.xs,
                    height: '100%',
                    minHeight: 110,
                    display: 'flex',
                    flexDirection: 'column',
                    position: 'relative',
                }}
            >
                <Button
                    size="small"
                    startIcon={<AddIcon />}
                    onClick={onAddStep}
                    disabled={addDisabled}
                    {...longPressHandlers}
                    sx={{
                        position: 'absolute',
                        inset: 0,
                        width: '100%',
                        height: '100%',
                        display: 'flex',
                        alignItems: 'center',
                        justifyContent: 'center',
                        ...longPressSx,
                    }}
                >
                    Add step
                </Button>
            </Box>
        );
    }

    const { step, index } = node;
    const doers = (step.doer_ids ?? []).map((id) => getEmployeeById(id)).filter((e): e is NonNullable<typeof e> => !!e);

    return (
        <Box
            draggable={canWrite && !isPending}
            onDragStart={(e) => {
                e.dataTransfer.effectAllowed = 'move';
                onStepDragStart(step.id);
            }}
            onDragOver={(e) => {
                e.preventDefault();
                onStepDragOver(step.id);
            }}
            onDragLeave={() => onStepDragLeave(step.id)}
            onDrop={(e) => {
                e.preventDefault();
                onStepDrop(step.id);
            }}
            onDragEnd={onStepDragEnd}
            sx={{
                border: '1px solid',
                borderColor: isInsertOver ? 'secondary.main' : isDragOver ? 'primary.main' : 'divider',
                borderRadius: 1,
                p: 2,
                bgcolor: 'searchBar.background',
                opacity: isDragging ? 0.5 : 1,
                cursor: canWrite && !isPending ? 'grab' : 'default',
                transition: 'opacity 0.15s, border-color 0.15s',
            }}
        >
            <Box sx={{ display: 'flex', alignItems: 'center', gap: 1.5, mb: 1.5 }}>
                <StepNumberAvatar number={index + 1} color={step.color} />
                <Typography
                    variant="caption"
                    component="p"
                    sx={{
                        m: 0,
                        flex: 1,
                        minWidth: 0,
                        wordBreak: 'break-word',
                        display: '-webkit-box',
                        WebkitLineClamp: 2,
                        WebkitBoxOrient: 'vertical',
                        overflow: 'hidden',
                        textOverflow: 'ellipsis',
                        minHeight: (theme) => `calc(${theme.typography.caption.lineHeight} * 2em)`,
                    }}
                >
                    {step.name}
                </Typography>
                <TooltipButton
                    label="Options"
                    wrapperStyle={{ alignSelf: 'flex-start' }}
                    aria-label="options"
                    onClick={(e) => onMenuOpen(step.id, e.currentTarget)}
                    sx={{
                        color: isMenuOpen ? 'action.active' : 'inherit',
                        bgcolor: isMenuOpen ? 'action.hover' : 'transparent',
                    }}
                >
                    <MoreVertIcon fontSize="inherit" />
                </TooltipButton>
            </Box>
            <Box sx={{ ...spaceBetween, mx: 1 }}>
                <Chip
                    label={
                        step.type === 'LINK'
                            ? step.setting_async_mode
                                ? 'Async'
                                : 'Sync'
                            : step.setting_utility_mode
                              ? 'Async'
                              : formatDuration(step.duration)
                    }
                    variant="outlined"
                    color="secondary"
                    size="small"
                    sx={{ bgcolor: 'searchBar.background' }}
                />
                <Box sx={{ display: 'flex', alignItems: 'center', gap: 1 }}>
                    {step.type === 'LINK' ? (
                        <Chip
                            label="System"
                            variant="outlined"
                            color="secondary"
                            size="small"
                            sx={{ bgcolor: 'searchBar.background' }}
                        />
                    ) : doers.length === 0 ? (
                        <Chip
                            label="Unassigned"
                            variant="outlined"
                            color="secondary"
                            size="small"
                            sx={{ bgcolor: 'searchBar.background' }}
                        />
                    ) : (
                        <DoersChip doers={doers} />
                    )}
                </Box>
            </Box>
        </Box>
    );
});

interface BlueprintStepsGridProps {
    record: BlueprintItemProps['record'];
    canWrite: boolean;
    onAddStep: BlueprintItemProps['onAddStep'];
    onAddLinkStep: BlueprintItemProps['onAddLinkStep'];
    onSwapSteps: BlueprintItemProps['onSwapSteps'];
    onMoveSteps: BlueprintItemProps['onMoveSteps'];
    reorderModeArmed: boolean;
    pendingIds?: Set<string>;
    stepMenuOpenId: string | null;
    onStepMenuOpen: BlueprintItemProps['onStepMenuOpen'];
}

export default function BlueprintStepsGrid({
    record,
    canWrite,
    onAddStep,
    onAddLinkStep,
    onSwapSteps,
    onMoveSteps,
    reorderModeArmed,
    pendingIds,
    stepMenuOpenId,
    onStepMenuOpen,
}: BlueprintStepsGridProps) {
    const steps = record.steps;
    const { writeLocked } = useModuleMode('PIPELINES');
    const isMobile = useIsCompactScreen();
    const connectorGutter = (isMobile ? APP_SPACING.xs : APP_SPACING.sm) * 8;
    const { longPress, consumeLongPress } = useLongPressHandlers();
    const {
        draggingStepId,
        dragOverStepId,
        insertMode,
        handleStepDragStart,
        handleStepDragOver,
        handleStepDragLeave,
        handleStepDrop,
        handleStepDragEnd,
    } = useBlueprintItemViewModel(record.id, onSwapSteps, onMoveSteps, pendingIds, reorderModeArmed);

    const isStepMenuOpenFor = (node?: StepNode) => !!node && node.kind === 'step' && stepMenuOpenId === node.step.id;

    const isStepDragging = (node?: StepNode) => !!node && node.kind === 'step' && draggingStepId === node.step.id;

    const isStepDragOver = (node?: StepNode) => !!node && node.kind === 'step' && dragOverStepId === node.step.id;

    const isStepInsertOver = (node?: StepNode) => isStepDragOver(node) && insertMode;

    const blueprintPending = isTempId(record.id);

    const isStepPending = (node?: StepNode) =>
        !!node && node.kind === 'step' && (blueprintPending || (pendingIds?.has(node.step.id) ?? false));
    const addStepDisabled = !canWrite || writeLocked || blueprintPending || steps.length >= 100;

    const handleAddStep = useCallback(() => {
        if (consumeLongPress('add-step')) return;
        onAddStep(record.id);
    }, [consumeLongPress, onAddStep, record.id]);
    const handleAddLinkStep = useCallback(() => onAddLinkStep(record.id), [onAddLinkStep, record.id]);
    const addStepLongPressProps = useMemo(
        () => longPress('add-step', addStepDisabled ? undefined : handleAddLinkStep),
        [longPress, addStepDisabled, handleAddLinkStep],
    );

    const stepNodes: StepNode[] = [
        ...steps.map((step, i) => ({ kind: 'step' as const, step, index: i })),
        { kind: 'add' as const },
    ];
    const rows = buildRows(stepNodes);

    const gridRef = useRef<HTMLDivElement>(null);
    const [isNarrow, setIsNarrow] = useState(isMobile);

    useEffect(() => {
        const gridEl = gridRef.current;
        if (!gridEl) return;

        const observer = new ResizeObserver(([entry]) => {
            if (entry) setIsNarrow(entry.contentRect.width < 480);
        });
        observer.observe(gridEl);
        return () => observer.disconnect();
    }, []);

    const renderStepCard = (node: StepNode) => (
        <StepCard
            node={node}
            isMenuOpen={isStepMenuOpenFor(node)}
            onMenuOpen={onStepMenuOpen}
            onAddStep={handleAddStep}
            addLongPressProps={addStepLongPressProps}
            addDisabled={addStepDisabled}
            canWrite={canWrite && !writeLocked}
            isDragging={isStepDragging(node)}
            isDragOver={isStepDragOver(node)}
            isInsertOver={isStepInsertOver(node)}
            isPending={isStepPending(node)}
            onStepDragStart={handleStepDragStart}
            onStepDragOver={handleStepDragOver}
            onStepDragLeave={handleStepDragLeave}
            onStepDrop={handleStepDrop}
            onStepDragEnd={handleStepDragEnd}
        />
    );

    return (
        <AccordionDetails sx={{ pt: 0, px: APP_SPACING, pb: APP_SPACING, minWidth: 0, overflow: 'hidden' }}>
            <Box ref={gridRef} sx={{ width: '100%', minWidth: 0 }}>
                {isNarrow ? (
                    <Stack spacing={0}>
                        {stepNodes.map((node, i) => (
                            <Fragment key={node.kind === 'step' ? node.step.id : 'add'}>
                                {i > 0 && (
                                    <Box sx={{ display: 'flex', justifyContent: 'center' }}>
                                        <Box sx={{ width: 2, height: connectorGutter, bgcolor: 'divider' }} />
                                    </Box>
                                )}
                                {renderStepCard(node)}
                            </Fragment>
                        ))}
                    </Stack>
                ) : (
                    <Box
                        sx={{
                            display: 'grid',
                            gridTemplateColumns: `minmax(0, 1fr) ${connectorGutter}px minmax(0, 1fr)`,
                            alignItems: 'stretch',
                            width: '100%',
                            minWidth: 0,
                        }}
                    >
                        {rows.map((row, r) => (
                            <Fragment key={r}>
                                <Box sx={{ minWidth: 0 }}>{row.left && renderStepCard(row.left)}</Box>
                                <Box sx={{ display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
                                    {row.left && row.right && (
                                        <Box sx={{ width: '100%', height: 2, bgcolor: 'divider' }} />
                                    )}
                                </Box>
                                <Box sx={{ minWidth: 0 }}>{row.right && renderStepCard(row.right)}</Box>

                                {row.connectorSide && (
                                    <>
                                        <Box sx={{ display: 'flex', justifyContent: 'center' }}>
                                            {row.connectorSide === 'left' && (
                                                <Box
                                                    sx={{
                                                        width: 2,
                                                        height: connectorGutter,
                                                        bgcolor: 'divider',
                                                    }}
                                                />
                                            )}
                                        </Box>
                                        <Box />
                                        <Box sx={{ display: 'flex', justifyContent: 'center' }}>
                                            {row.connectorSide === 'right' && (
                                                <Box
                                                    sx={{
                                                        width: 2,
                                                        height: connectorGutter,
                                                        bgcolor: 'divider',
                                                    }}
                                                />
                                            )}
                                        </Box>
                                    </>
                                )}
                            </Fragment>
                        ))}
                    </Box>
                )}
            </Box>
        </AccordionDetails>
    );
}
