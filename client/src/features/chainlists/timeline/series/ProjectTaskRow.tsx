import { Fragment, memo, useRef, useState } from 'react';
import type { ChangeEvent, ReactNode } from 'react';
import { Box, CircularProgress, Divider, Typography } from '@mui/material';
import PlannedIcon from '@mui/icons-material/QuestionMarkTwoTone';
import CheckIcon from '@mui/icons-material/CheckTwoTone';
import CloseIcon from '@mui/icons-material/CloseTwoTone';
import SkipIcon from '@mui/icons-material/SkipNextTwoTone';
import EveryoneIcon from '@mui/icons-material/GroupAddTwoTone';
import PreviewIcon from '@mui/icons-material/VisibilityTwoTone';
import UploadIcon from '@mui/icons-material/UploadFileTwoTone';
import { APP_SPACING } from 'config/theme';
import { TooltipButton, ConfirmDialog } from 'components';
import { PlainTextEditor, usePlainTextEditor } from 'components/PlainTextEditor';
import { EmployeePicker, OptionPicker } from 'components';
import type { Employee } from 'providers/EmployeeProvider';
import { useEmployeeContext } from 'providers/EmployeeProvider';
import { useConfirmAction } from 'features/chainlists/shared/hooks/useConfirmAction';
import {
    EVERYONE,
    EVERYONE_LABEL,
    toDoerChoice,
    doerPickConfirmMessage,
} from 'features/chainlists/shared/utility/doerChoice';
import type { DoerPick } from 'features/chainlists/shared/utility/doerChoice';
import { useTaskAttachmentsViewModel } from './TaskAttachments.viewmodel';
import {
    formatTimelineDate,
    isAfterInstant,
    RESOLUTION_OPTIONS,
    getDisabledResolutions,
    getStepTraits,
    getStepCardTraits,
    isCardWriteLocked,
    deriveTextFields,
    POINT_CARD_HEIGHT,
    isLinkProgressComplete,
    CONNECTOR_WIDTH,
    getCardWidth,
    DOER_FIELD_WIDTH,
    TIMESTAMP_COLUMN_WIDTH,
    START_CARD_ACTION_WIDTH,
    REMARKS_PREVIEW_WIDTH,
    REMARKS_MAX_LENGTH,
    actionIconBoxSx,
    selectableTimelineCellSx,
} from './ProjectTaskRow.model';
import type { ProjectTaskRowProps } from './ProjectTaskRow.types';
import { RowGate } from './RowGate';
import { stepUnit } from './ProgressiveRow.model';
import type { ChainlistStep } from 'features/chainlists/shared/series/BlueprintItem.types';
import { appendFormulaFields } from '../utility/formulaFields';
import { splitColorSegments } from 'utils/formula';
import { useProjectTaskRowViewModel } from './ProjectTaskRow.viewmodel';
import { useFieldsScroll } from './useFieldsScroll';
import { useRemarksScroll } from './useRemarksScroll';
import type { DoerChoice, PointResolution, RowFormField } from 'features/chainlists/shared/series/Task.types';
import type { TaskPoint } from './TimelineView.types';

const rotatedLinkProgressSx = {
    transform: 'rotate(-90deg)',
} as const;

const EMPTY_FORM_DATA: RowFormField[] = [];

const renderFieldData = (data: string | string[]) => {
    if (Array.isArray(data)) return data.length > 0 ? data.join(', ') : '—';
    if (!data) return '—';
    const segments = splitColorSegments(data);
    if (segments.length === 1 && !segments[0]!.color) return data;
    return segments.map((segment, i) =>
        segment.color ? (
            <Box key={i} component="span" sx={{ color: segment.color }}>
                {segment.text}
            </Box>
        ) : (
            <Fragment key={i}>{segment.text}</Fragment>
        ),
    );
};

export function TimelineDot({ color, icon }: { color: string; icon: ReactNode }) {
    return (
        <Box
            sx={{
                border: '2px solid',
                borderColor: color,
                borderRadius: '50%',
                p: '3px',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
                bgcolor: 'searchBar.background',
                flexShrink: 0,
            }}
        >
            {icon}
        </Box>
    );
}

export function Connector() {
    return (
        <Box sx={{ width: CONNECTOR_WIDTH, flexShrink: 0, display: 'flex', alignItems: 'center' }}>
            <Box sx={{ width: '100%', height: 2, bgcolor: 'divider' }} />
        </Box>
    );
}

const PendingAssignmentCard = memo(function PendingAssignmentCard({
    step,
    cardWidth,
    canChooseDoer,
    onChoose,
}: {
    step: ChainlistStep;
    cardWidth: number;
    canChooseDoer: boolean;
    onChoose: (doerChoice: DoerChoice) => void;
}) {
    const [selectedDoer, setSelectedDoer] = useState<Employee | null>(null);
    const doerConfirm = useConfirmAction<DoerPick>((pick) => onChoose(toDoerChoice(pick)));
    const choiceBoxSx = {
        ...actionIconBoxSx,
        ...(canChooseDoer && { '&:hover': { borderColor: 'text.primary' } }),
    };

    const handleCancel = () => {
        setSelectedDoer(null);
        doerConfirm.cancel();
    };

    return (
        <Box
            sx={{
                width: cardWidth,
                height: POINT_CARD_HEIGHT,
                flexShrink: 0,
                display: 'flex',
                alignItems: 'center',
                gap: APP_SPACING.xs,
                border: '1px solid',
                borderColor: 'primary.main',
                borderRadius: 1,
                p: APP_SPACING.xs,
                bgcolor: 'searchBar.background',
            }}
        >
            <Box sx={{ flex: 1, minWidth: 0 }}>
                <EmployeePicker
                    pickerMode="single"
                    required
                    label="Doer"
                    value={selectedDoer}
                    onChange={(emp) => {
                        setSelectedDoer(emp);
                        if (emp) doerConfirm.request(emp);
                    }}
                    filterIds={step.doer_ids ?? []}
                    filterType="whitelist"
                    filterMode="removed"
                    disabled={!canChooseDoer}
                />
            </Box>
            <Box component="span" sx={choiceBoxSx}>
                <TooltipButton
                    label="Distribute"
                    aria-label="distribute step"
                    onClick={() => doerConfirm.request(EVERYONE)}
                    disabled={!canChooseDoer}
                >
                    <EveryoneIcon />
                </TooltipButton>
            </Box>
            <Box component="span" sx={choiceBoxSx}>
                <TooltipButton
                    label="Skip"
                    aria-label="skip step"
                    onClick={() => doerConfirm.request(null)}
                    disabled={!canChooseDoer}
                >
                    <SkipIcon />
                </TooltipButton>
            </Box>
            <ConfirmDialog
                isOpen={doerConfirm.pending !== null}
                description={doerPickConfirmMessage(doerConfirm.pending?.value)}
                onCancel={handleCancel}
                onConfirm={doerConfirm.confirm}
            />
        </Box>
    );
});

const SkippedCard = memo(function SkippedCard({ cardWidth }: { cardWidth: number }) {
    return (
        <Box
            sx={{
                width: cardWidth,
                height: POINT_CARD_HEIGHT,
                flexShrink: 0,
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
                border: '1px solid',
                borderColor: 'divider',
                borderRadius: 1,
                bgcolor: 'searchBar.background',
            }}
        >
            <SkipIcon sx={{ color: 'text.disabled' }} />
        </Box>
    );
});

export const FutureCard = memo(function FutureCard({ cardWidth }: { cardWidth: number | string }) {
    return (
        <Box
            sx={{
                width: cardWidth,
                height: POINT_CARD_HEIGHT,
                flexShrink: 0,
                border: '1px dashed',
                borderColor: 'divider',
                borderRadius: 1,
            }}
        />
    );
});

const LinkProgressCard = memo(function LinkProgressCard({
    cardWidth,
    isActive,
    progress,
}: {
    cardWidth: number;
    isActive: boolean;
    progress: { done: number; total: number };
}) {
    return (
        <Box
            sx={{
                width: cardWidth,
                height: POINT_CARD_HEIGHT,
                flexShrink: 0,
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
                border: '1px solid',
                borderColor: isActive && !isLinkProgressComplete(progress) ? 'primary.main' : 'divider',
                borderRadius: 1,
                bgcolor: 'searchBar.background',
            }}
        >
            <Typography variant="caption" component="p" sx={{ m: 0, whiteSpace: 'nowrap' }}>
                {`${progress.done}/${progress.total} completed`}
            </Typography>
        </Box>
    );
});

const LinkCard = memo(function LinkCard({
    cardWidth,
    isActive,
    progress,
    formData,
}: {
    cardWidth: number;
    isActive: boolean;
    progress: { done: number; total: number } | { nodeCount: number };
    formData: RowFormField[];
}) {
    const textFields = deriveTextFields(formData);
    const { fieldsScrollRef } = useFieldsScroll();

    return (
        <Box
            sx={{
                width: cardWidth,
                height: POINT_CARD_HEIGHT,
                flexShrink: 0,
                display: 'flex',
                alignItems: 'center',
                border: '1px solid',
                borderColor: isActive ? 'primary.main' : 'divider',
                borderRadius: 1,
                py: APP_SPACING.xs,
                pl: APP_SPACING.xs / 2,
                pr: APP_SPACING.xs / 2,
                bgcolor: 'searchBar.background',
                ...selectableTimelineCellSx,
            }}
        >
            <Box
                sx={{
                    width: START_CARD_ACTION_WIDTH,
                    height: START_CARD_ACTION_WIDTH,
                    flexShrink: 0,
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'center',
                    mr: APP_SPACING.xs / 2,
                }}
            >
                <Typography
                    variant="caption"
                    component="p"
                    sx={{ ...rotatedLinkProgressSx, m: 0, whiteSpace: 'nowrap' }}
                >
                    {'nodeCount' in progress ? `${progress.nodeCount}X` : `${progress.done}/${progress.total}`}
                </Typography>
            </Box>
            <Box
                ref={fieldsScrollRef}
                sx={{
                    flex: 1,
                    minWidth: 0,
                    overflowX: 'auto',
                    display: 'inline-flex',
                    alignItems: 'center',
                }}
            >
                {textFields.length > 0 ? (
                    <Box
                        sx={{
                            position: 'relative',
                            flexShrink: 0,
                            minWidth: '100%',
                            display: 'flex',
                            alignItems: 'center',
                        }}
                    >
                        {textFields.map((field, i) => (
                            <Fragment key={field.label}>
                                {i > 0 && <Divider orientation="vertical" flexItem sx={{ mx: 1.5 }} />}
                                <Box sx={{ flexShrink: 0, whiteSpace: 'nowrap' }}>
                                    <Typography variant="caption" component="p" sx={{ m: 0, mb: 1 }}>
                                        {field.label}
                                    </Typography>
                                    <Typography
                                        variant="caption"
                                        component="p"
                                        data-timeline-selectable-cell
                                        sx={{ m: 0 }}
                                    >
                                        {renderFieldData(field.data)}
                                    </Typography>
                                </Box>
                            </Fragment>
                        ))}
                        <Box
                            sx={{
                                position: 'absolute',
                                left: 0,
                                right: 0,
                                top: '50%',
                                height: '1px',
                                bgcolor: 'divider',
                            }}
                        />
                    </Box>
                ) : (
                    <Box
                        component="p"
                        sx={{
                            m: 0,
                            width: '100%',
                            height: '100%',
                            display: 'flex',
                            alignItems: 'center',
                            justifyContent: 'center',
                            color: 'text.disabled',
                            fontSize: '0.75rem',
                            lineHeight: 1.66,
                        }}
                    >
                        No response yet
                    </Box>
                )}
            </Box>
        </Box>
    );
});

const NormalCard = memo(function NormalCard({
    step,
    point,
    cardWidth,
    isActive,
    canAct,
    canWrite,
    writeDisabled,
    isStepSwapPending,
    onResolve,
    onUploadFiles,
    onDeleteAttachment,
    onSaveRemarks,
}: {
    step: ChainlistStep;
    point: TaskPoint;
    cardWidth: number;
    isActive: boolean;
    canAct: boolean;
    canWrite: boolean;
    writeDisabled?: boolean;
    isStepSwapPending: boolean;
    onResolve: (resolution: PointResolution) => void;
    onUploadFiles: (taskId: string, files: File[]) => Promise<void>;
    onDeleteAttachment: (taskId: string, url: string) => void;
    onSaveRemarks: (taskId: string, value: string) => void;
}) {
    const { getEmployeeById } = useEmployeeContext();
    const chosenDoer = point.chosen_doer_id ? getEmployeeById(point.chosen_doer_id) : null;
    const doerOption = point.chosen_doer_id
        ? chosenDoer && { value: chosenDoer.id, label: chosenDoer.name }
        : { value: EVERYONE, label: EVERYONE_LABEL };
    const traits = getStepTraits(step);
    const isDelayed =
        point.resolution === 'COMPLETED' &&
        !!point.planned_at &&
        !!point.resolved_at &&
        isAfterInstant(point.resolved_at, point.planned_at);
    const resolvedColor = point.resolution === 'CANCELLED' ? 'error.main' : isDelayed ? 'warning.main' : 'success.main';
    const fileCount = point.attachments.filter((a) => a.type !== 'location').length;
    const hasFileAttachments = fileCount > 0;
    const disabledResolutions = getDisabledResolutions(step.setting_file_upload, hasFileAttachments);

    const fileInputRef = useRef<HTMLInputElement>(null);
    const { uploading, atMax, previewLoading, handleFilesSelected, openPreview } = useTaskAttachmentsViewModel({
        taskId: point.id,
        attachments: point.attachments,
        onUpload: onUploadFiles,
        onDeleteAttachment: canWrite && !isStepSwapPending ? onDeleteAttachment : undefined,
        removeDisabled: writeDisabled,
    });
    const handleFileChange = (e: ChangeEvent<HTMLInputElement>) => {
        const files = Array.from(e.target.files ?? []);
        e.target.value = '';
        handleFilesSelected(files);
    };
    const hasAttachmentsBlock = traits.fileUpload || traits.recordLocation;
    const previewDisabled = point.attachments.length === 0 || previewLoading;
    const uploadDisabledResolved = point.resolution === 'CANCELLED' || !canAct || uploading || atMax;

    const remarksEditor = usePlainTextEditor({
        value: point.remarks ?? '',
        onSave: (value) => onSaveRemarks(point.id, value),
        maxLength: REMARKS_MAX_LENGTH,
    });
    const { remarksScrollRef } = useRemarksScroll();

    return (
        <Box
            sx={{
                width: cardWidth,
                height: POINT_CARD_HEIGHT,
                flexShrink: 0,
                display: 'flex',
                flexDirection: 'column',
                justifyContent: 'center',
                gap: 1,
                border: '1px solid',
                borderColor: isActive ? 'primary.main' : 'divider',
                borderRadius: 1,
                p: APP_SPACING.xs,
                bgcolor: 'searchBar.background',
            }}
        >
            <Box sx={{ display: 'flex', alignItems: 'center', gap: APP_SPACING.xs }}>
                {!step.setting_utility_mode && (
                    <Box sx={{ width: TIMESTAMP_COLUMN_WIDTH, flexShrink: 0, minWidth: 0 }}>
                        <Box sx={{ display: 'flex', alignItems: 'center', gap: 0.75 }}>
                            <TimelineDot
                                color="primary.main"
                                icon={<PlannedIcon sx={{ fontSize: 12, color: 'primary.main' }} />}
                            />
                            <Typography variant="caption" component="p" sx={{ m: 0 }} noWrap>
                                {point.planned_at ? formatTimelineDate(point.planned_at) : '—'}
                            </Typography>
                        </Box>
                        {point.resolution && point.resolved_at && (
                            <>
                                <Box sx={{ width: '1px', height: 8, bgcolor: 'divider', ml: '11px' }} />
                                <Box sx={{ display: 'flex', alignItems: 'center', gap: 0.75 }}>
                                    <TimelineDot
                                        color={resolvedColor}
                                        icon={
                                            point.resolution === 'COMPLETED' ? (
                                                <CheckIcon sx={{ fontSize: 12, color: resolvedColor }} />
                                            ) : (
                                                <CloseIcon sx={{ fontSize: 12, color: resolvedColor }} />
                                            )
                                        }
                                    />
                                    <Typography variant="caption" component="p" sx={{ m: 0 }}>
                                        {formatTimelineDate(point.resolved_at)}
                                    </Typography>
                                </Box>
                            </>
                        )}
                    </Box>
                )}
                {traits.remarks ? (
                    <Box ref={remarksScrollRef} sx={{ width: REMARKS_PREVIEW_WIDTH, flexShrink: 0, height: 56 }}>
                        <PlainTextEditor
                            content={remarksEditor.content}
                            focused={remarksEditor.focused}
                            onChange={remarksEditor.setContent}
                            onFocus={remarksEditor.handleFocus}
                            onBlur={remarksEditor.handleBlur}
                            onEnterEdit={remarksEditor.focusTextarea}
                            textareaRef={remarksEditor.textareaRef}
                            readOnly={!canAct}
                            maxLength={REMARKS_MAX_LENGTH}
                            placeholder="No remarks yet"
                            editingPlaceholder="Start typing remarks..."
                            placeholderAlign="center"
                            sx={{
                                p: 0,
                                minHeight: 0,
                                height: '100%',
                                overflowY: 'auto',
                                overscrollBehavior: 'contain',
                                fontSize: '0.75rem',
                                lineHeight: 1.66,
                            }}
                        />
                    </Box>
                ) : step.setting_utility_mode ? (
                    <Box sx={{ width: TIMESTAMP_COLUMN_WIDTH, flexShrink: 0, minWidth: 0 }}>
                        <Typography variant="caption" component="p" sx={{ m: 0, textAlign: 'center' }} noWrap>
                            {`${fileCount} ${fileCount === 1 ? 'file' : 'files'}`}
                        </Typography>
                    </Box>
                ) : null}
                {hasAttachmentsBlock && (
                    <Box component="span" sx={actionIconBoxSx}>
                        <TooltipButton
                            label="Preview"
                            aria-label="preview files"
                            onClick={openPreview}
                            disabled={previewDisabled}
                        >
                            {previewLoading ? <CircularProgress size={18} /> : <PreviewIcon />}
                        </TooltipButton>
                    </Box>
                )}
                {traits.fileUpload && (
                    <>
                        <Box component="span" sx={actionIconBoxSx}>
                            <TooltipButton
                                label="Upload"
                                aria-label="upload files"
                                onClick={() => fileInputRef.current?.click()}
                                disabled={uploadDisabledResolved}
                            >
                                {uploading ? <CircularProgress size={18} /> : <UploadIcon />}
                            </TooltipButton>
                        </Box>
                        <input
                            type="file"
                            accept="image/jpeg,image/png,image/webp,image/heic,image/heif,application/pdf"
                            multiple
                            hidden
                            ref={fileInputRef}
                            onChange={handleFileChange}
                        />
                    </>
                )}
                {traits.chooseDoer && (
                    <OptionPicker
                        sx={{
                            width: DOER_FIELD_WIDTH,
                            flexShrink: 0,
                            '& input': { textOverflow: 'ellipsis', overflow: 'hidden' },
                        }}
                        options={doerOption ? [doerOption] : []}
                        value={doerOption?.value ?? null}
                        onChange={() => {}}
                        label={point.chosen_doer_id ? 'Doer' : 'Doers'}
                        disabled
                    />
                )}
                {!step.setting_utility_mode && (
                    <OptionPicker
                        required={isActive && canAct}
                        sx={{ width: { xs: traits.fileUpload ? 76 : 112, sm: 112 }, flexShrink: 0 }}
                        options={RESOLUTION_OPTIONS}
                        getOptionDisabled={(o) => disabledResolutions.includes(o.value)}
                        value={point.resolution}
                        onChange={onResolve}
                        label="Status"
                        disabled={!isActive || !canAct}
                    />
                )}
            </Box>
        </Box>
    );
});

export default memo(function ProjectTaskRow({
    row,
    steps,
    canWrite,
    writeDisabled,
    currentEmployeeId,
    pendingIds,
    pendingDoerChoiceIds,
    onResolve,
    onChooseDoer,
    onUploadFiles,
    onDeleteAttachment,
    onSaveRemarks,
    getLinkProgress,
    getLinkNodeCount,
    getLinkFormData,
}: ProjectTaskRowProps) {
    const { orderedPoints, linkFieldsByStep } = useProjectTaskRowViewModel({ row, steps, getLinkFormData });

    return (
        <Box
            id={`chainlist-timeline-row-${row.id}`}
            sx={{
                display: 'flex',
                alignItems: 'stretch',
                pr: '1px',
            }}
        >
            {orderedPoints.map(({ step, point, pointIndex }, index) => {
                const isStepSwapPending =
                    pointIndex < 0 || isCardWriteLocked(step, point, pendingIds, pendingDoerChoiceIds);
                const cardTraits = getStepCardTraits(
                    orderedPoints,
                    index,
                    currentEmployeeId,
                    isStepSwapPending,
                    row.created_at,
                );
                const cardWidth = getCardWidth(step);
                const isLightweight = cardTraits.variant === 'skipped' || cardTraits.variant === 'future';

                return (
                    <Fragment key={point.step_id}>
                        {cardTraits.variant === 'skipped' && <SkippedCard cardWidth={cardWidth} />}
                        {cardTraits.variant === 'future' && <FutureCard cardWidth={cardWidth} />}
                        {!isLightweight && (
                            <RowGate unit={stepUnit(index)} fallback={<FutureCard cardWidth={cardWidth} />}>
                                {cardTraits.variant === 'pendingAssignment' && (
                                    <PendingAssignmentCard
                                        step={step}
                                        cardWidth={cardWidth}
                                        canChooseDoer={cardTraits.canChooseDoer}
                                        onChoose={(doerChoice) => onChooseDoer(row.id, pointIndex, doerChoice)}
                                    />
                                )}
                                {cardTraits.variant === 'link' &&
                                    (step.setting_independent_form ? (
                                        <LinkCard
                                            cardWidth={cardWidth}
                                            isActive={cardTraits.isActive}
                                            progress={
                                                step.link_blueprint
                                                    ? {
                                                          nodeCount: getLinkNodeCount(
                                                              step.link_blueprint.id,
                                                              row.serial_number,
                                                          ),
                                                      }
                                                    : { done: 0, total: 0 }
                                            }
                                            formData={appendFormulaFields(
                                                step.formula_data,
                                                row.form_data,
                                                linkFieldsByStep.get(step.position + 1) ?? EMPTY_FORM_DATA,
                                                linkFieldsByStep,
                                            )}
                                        />
                                    ) : (
                                        <LinkProgressCard
                                            cardWidth={cardWidth}
                                            isActive={cardTraits.isActive}
                                            progress={
                                                step.link_blueprint
                                                    ? getLinkProgress(step.link_blueprint.id, point.linked_row_id)
                                                    : { done: 0, total: 0 }
                                            }
                                        />
                                    ))}
                                {cardTraits.variant === 'normal' && (
                                    <NormalCard
                                        step={step}
                                        point={point}
                                        cardWidth={cardWidth}
                                        isActive={cardTraits.isActive}
                                        canAct={cardTraits.canAct}
                                        canWrite={canWrite}
                                        writeDisabled={writeDisabled}
                                        isStepSwapPending={isStepSwapPending}
                                        onResolve={(resolution) => onResolve(row.id, pointIndex, resolution)}
                                        onUploadFiles={onUploadFiles}
                                        onDeleteAttachment={onDeleteAttachment}
                                        onSaveRemarks={onSaveRemarks}
                                    />
                                )}
                            </RowGate>
                        )}
                        {index < orderedPoints.length - 1 && <Connector />}
                    </Fragment>
                );
            })}
        </Box>
    );
});
