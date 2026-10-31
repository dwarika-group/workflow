import { Fragment, useRef } from 'react';
import type { ChangeEvent, ReactNode } from 'react';
import { AccordionDetails, Box, Chip, CircularProgress, Divider, Typography } from '@mui/material';
import PlannedIcon from '@mui/icons-material/QuestionMarkTwoTone';
import PreviewIcon from '@mui/icons-material/VisibilityTwoTone';
import UploadIcon from '@mui/icons-material/UploadFileTwoTone';
import SkipIcon from '@mui/icons-material/SkipNextTwoTone';
import EveryoneIcon from '@mui/icons-material/GroupAddTwoTone';
import RemoveIcon from '@mui/icons-material/DeleteTwoTone';
import { alpha } from '@mui/material/styles';
import type { Theme } from '@mui/material/styles';
import {
    TooltipButton,
    DoersChip,
    MarkdownEditor,
    useMarkdownEditor,
    StepNumberAvatar,
    ConfirmDialog,
} from 'components';
import { EmployeePicker, OptionPicker } from 'components';
import { useEmployeeContext } from 'providers/EmployeeProvider';
import { spaceBetween, APP_SPACING } from 'config/theme';
import { formatDuration } from 'components/FormEngine/duration';
import { useTaskAttachmentsViewModel } from 'features/chainlists/timeline/series/TaskAttachments.viewmodel';
import { useConfirmAction } from 'features/chainlists/shared/hooks/useConfirmAction';
import {
    EVERYONE,
    toDoerChoice,
    pickedEmployee,
    doerPickConfirmMessage,
} from 'features/chainlists/shared/utility/doerChoice';
import type { DoerPick } from 'features/chainlists/shared/utility/doerChoice';
import {
    formatTimelineDate,
    TIMESTAMP_COLUMN_WIDTH,
    RESOLUTION_OPTIONS,
    getDisabledResolutions,
    REMARKS_MAX_LENGTH,
} from 'features/chainlists/timeline/series/ProjectTaskRow.model';
import { useRowStartCardViewModel } from 'features/chainlists/timeline/series/RowStartCard.viewmodel';
import type { ChainlistStep } from 'features/chainlists/shared/series/BlueprintItem.types';
import type { DoerChoice, PointResolution } from 'features/chainlists/shared/series/Task.types';
import type { WorkspaceTask } from './WorkspaceView.types';

function TimelineDot({ color, icon }: { color: string; icon: ReactNode }) {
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

const actionIconBoxSx = {
    width: 56,
    height: 56,
    flexShrink: 0,
    display: 'inline-flex',
    alignItems: 'center',
    justifyContent: 'center',
    border: '1px solid',
    borderColor: (theme: Theme) => alpha(theme.palette.text.primary, 0.23),
    borderRadius: 1,
} as const;

interface WorkspaceTaskDetailsProps {
    task: WorkspaceTask;
    canWrite: boolean;
    writeDisabled?: boolean;
    step: ChainlistStep | undefined;
    stepNumber: number;
    onResolve: (taskId: string, resolution: PointResolution) => void;
    onUploadFiles: (taskId: string, files: File[]) => Promise<void>;
    onDeleteAttachment: (taskId: string, url: string) => void;
    onDeleteFormPhoto: (rowId: string, type: 'photo' | 'document', url: string) => void;
    onSaveRemarks: (taskId: string, value: string) => void;
    onChooseDoer: (taskId: string, doerChoice: DoerChoice) => void;
    onRemoveRow: (rowId: string) => void;
}

export default function WorkspaceTaskDetails({
    task,
    canWrite,
    writeDisabled,
    step,
    stepNumber,
    onResolve,
    onUploadFiles,
    onDeleteAttachment,
    onDeleteFormPhoto,
    onSaveRemarks,
    onChooseDoer,
    onRemoveRow,
}: WorkspaceTaskDetailsProps) {
    const pendingDoerChoice = task.planned_at === null;
    const { getEmployeeById } = useEmployeeContext();
    const stepDoers =
        step?.doer_ids.map((id) => getEmployeeById(id)).filter((e): e is NonNullable<typeof e> => !!e) ?? [];
    const { textFields, hasAttachments, previewLoading, openPreview, fieldsScrollRef } = useRowStartCardViewModel({
        rowId: task.row_id,
        fields: task.form_data,
        onDeleteFormPhoto: canWrite ? onDeleteFormPhoto : undefined,
        removeDisabled: writeDisabled,
    });
    const stepRemarksEditor = useMarkdownEditor({
        value: task.remarks ?? '',
        onSave: (value) => onSaveRemarks(task.id, value),
        maxLength: REMARKS_MAX_LENGTH,
    });

    const fileInputRef = useRef<HTMLInputElement>(null);
    const {
        uploading: stepUploading,
        atMax: stepAtMax,
        previewLoading: stepPreviewLoading,
        handleFilesSelected,
        openPreview: openStepPreview,
    } = useTaskAttachmentsViewModel({
        taskId: task.id,
        attachments: task.attachments,
        onUpload: onUploadFiles,
        onDeleteAttachment: canWrite ? onDeleteAttachment : undefined,
        removeDisabled: writeDisabled,
    });
    const handleFileChange = (e: ChangeEvent<HTMLInputElement>) => {
        const files = Array.from(e.target.files ?? []);
        e.target.value = '';
        handleFilesSelected(files);
    };
    const stepHasAttachmentsBlock = task.setting_file_upload !== 'DISABLED' || task.setting_record_location;
    const stepPreviewDisabled = task.attachments.length === 0 || stepPreviewLoading;
    const stepUploadDisabled = stepUploading || stepAtMax;

    const hasFileAttachments = task.attachments.some((a) => a.type !== 'location');
    const disabledResolutions = getDisabledResolutions(task.setting_file_upload, hasFileAttachments);

    const doerConfirm = useConfirmAction<DoerPick>((pick) => onChooseDoer(task.id, toDoerChoice(pick)));

    return (
        <>
            <AccordionDetails sx={{ pt: 0, px: APP_SPACING, pb: APP_SPACING, minWidth: 0, overflow: 'hidden' }}>
                {step && (
                    <Box
                        sx={{
                            border: '1px solid',
                            borderColor: 'divider',
                            borderRadius: 1,
                            bgcolor: 'searchBar.background',
                            p: APP_SPACING.xs,
                            mb: APP_SPACING,
                        }}
                    >
                        <Box sx={{ display: 'flex', alignItems: 'center', gap: 1.5, mb: 1.5 }}>
                            <StepNumberAvatar number={stepNumber} color={step.color} />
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
                        </Box>
                        <Box sx={{ ...spaceBetween, mx: 1 }}>
                            <Chip
                                label={
                                    step.type === 'LINK'
                                        ? step.setting_async_mode
                                            ? 'Async'
                                            : 'Sync'
                                        : formatDuration(step.duration)
                                }
                                variant="outlined"
                                color="secondary"
                                size="small"
                                sx={{ bgcolor: 'searchBar.background' }}
                            />
                            {step.type === 'LINK' ? (
                                <Chip
                                    label="System"
                                    variant="outlined"
                                    color="secondary"
                                    size="small"
                                    sx={{ bgcolor: 'searchBar.background' }}
                                />
                            ) : stepDoers.length === 0 ? (
                                <Chip
                                    label="Unassigned"
                                    variant="outlined"
                                    color="secondary"
                                    size="small"
                                    sx={{ bgcolor: 'searchBar.background' }}
                                />
                            ) : (
                                <DoersChip doers={stepDoers} />
                            )}
                        </Box>
                    </Box>
                )}
                <Box
                    sx={{
                        display: 'flex',
                        flexDirection: 'column',
                        gap: 1.5,
                        border: '1px solid',
                        borderColor: 'divider',
                        borderRadius: 1,
                        p: 1.5,
                        bgcolor: 'searchBar.background',
                        mb: APP_SPACING,
                    }}
                >
                    <Box sx={{ display: 'flex', alignItems: 'center', gap: 1.5 }}>
                        <Box
                            ref={fieldsScrollRef}
                            sx={{
                                flex: 1,
                                minWidth: 0,
                                overflowX: 'auto',
                                display: 'inline-flex',
                                alignItems: 'center',
                                gap: 1.5,
                            }}
                        >
                            <Box
                                sx={{
                                    position: 'relative',
                                    flexShrink: 0,
                                    display: 'flex',
                                    alignItems: 'center',
                                }}
                            >
                                <Box sx={{ flexShrink: 0, whiteSpace: 'nowrap' }}>
                                    <Typography variant="caption" component="p" sx={{ m: 0, mb: 1 }}>
                                        Timestamp
                                    </Typography>
                                    <Typography variant="caption" component="p" sx={{ m: 0 }}>
                                        {formatTimelineDate(task.row_created_at)}
                                    </Typography>
                                </Box>
                                {textFields.map((field) => (
                                    <Fragment key={field.label}>
                                        <Divider orientation="vertical" flexItem sx={{ mx: 1.5 }} />
                                        <Box sx={{ flexShrink: 0, whiteSpace: 'nowrap' }}>
                                            <Typography variant="caption" component="p" sx={{ m: 0, mb: 1 }}>
                                                {field.label}
                                            </Typography>
                                            <Typography variant="caption" component="p" sx={{ m: 0 }}>
                                                {field.data || '—'}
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
                        </Box>
                        <Box sx={{ display: 'flex', gap: 1.5, flexShrink: 0 }}>
                            <Box component="span" sx={actionIconBoxSx}>
                                <TooltipButton
                                    label="Preview"
                                    aria-label="preview attachments"
                                    onClick={openPreview}
                                    disabled={!hasAttachments || previewLoading}
                                >
                                    {previewLoading ? <CircularProgress size={18} /> : <PreviewIcon />}
                                </TooltipButton>
                            </Box>
                            {canWrite && (
                                <Box component="span" sx={actionIconBoxSx}>
                                    <TooltipButton
                                        label="Remove"
                                        aria-label="remove row"
                                        color="error"
                                        disabled={writeDisabled}
                                        onClick={() => onRemoveRow(task.row_id)}
                                    >
                                        <RemoveIcon />
                                    </TooltipButton>
                                </Box>
                            )}
                        </Box>
                    </Box>
                </Box>
                <Box
                    sx={{
                        display: 'flex',
                        flexDirection: 'column',
                        gap: 1.5,
                        border: '1px solid',
                        borderColor: 'divider',
                        borderRadius: 1,
                        p: 1.5,
                        bgcolor: 'searchBar.background',
                    }}
                >
                    {pendingDoerChoice ? (
                        <Box sx={{ display: 'flex', alignItems: 'center', gap: 1.5 }}>
                            <Box sx={{ flex: 1, minWidth: 0 }}>
                                <EmployeePicker
                                    pickerMode="single"
                                    required
                                    label="Doer"
                                    value={pickedEmployee(doerConfirm.pending?.value)}
                                    onChange={(emp) => {
                                        if (emp) doerConfirm.request(emp);
                                    }}
                                    filterIds={step?.doer_ids ?? []}
                                    filterType="whitelist"
                                    filterMode="removed"
                                />
                            </Box>
                            <Box component="span" sx={actionIconBoxSx}>
                                <TooltipButton
                                    label="Distribute"
                                    aria-label="distribute step"
                                    onClick={() => doerConfirm.request(EVERYONE)}
                                >
                                    <EveryoneIcon />
                                </TooltipButton>
                            </Box>
                            <Box component="span" sx={actionIconBoxSx}>
                                <TooltipButton
                                    label="Skip"
                                    aria-label="skip step"
                                    onClick={() => doerConfirm.request(null)}
                                >
                                    <SkipIcon />
                                </TooltipButton>
                            </Box>
                        </Box>
                    ) : (
                        <Box sx={spaceBetween}>
                            <Box sx={{ width: TIMESTAMP_COLUMN_WIDTH, flexShrink: 0, minWidth: 0 }}>
                                <Box sx={{ display: 'flex', alignItems: 'center', gap: 0.75 }}>
                                    <TimelineDot
                                        color="primary.main"
                                        icon={<PlannedIcon sx={{ fontSize: 12, color: 'primary.main' }} />}
                                    />
                                    <Typography variant="caption" component="p" sx={{ m: 0 }} noWrap>
                                        {formatTimelineDate(task.planned_at)}
                                    </Typography>
                                </Box>
                            </Box>
                            <Box sx={{ display: 'flex', alignItems: 'center', gap: 1.5 }}>
                                {stepHasAttachmentsBlock && (
                                    <Box component="span" sx={actionIconBoxSx}>
                                        <TooltipButton
                                            label="Preview"
                                            aria-label="preview files"
                                            onClick={openStepPreview}
                                            disabled={stepPreviewDisabled}
                                        >
                                            {stepPreviewLoading ? <CircularProgress size={18} /> : <PreviewIcon />}
                                        </TooltipButton>
                                    </Box>
                                )}
                                {task.setting_file_upload !== 'DISABLED' && (
                                    <>
                                        <Box component="span" sx={actionIconBoxSx}>
                                            <TooltipButton
                                                label="Upload"
                                                aria-label="upload files"
                                                onClick={() => fileInputRef.current?.click()}
                                                disabled={stepUploadDisabled}
                                            >
                                                {stepUploading ? <CircularProgress size={18} /> : <UploadIcon />}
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
                                <OptionPicker
                                    required
                                    sx={{
                                        width: { xs: task.setting_file_upload !== 'DISABLED' ? 76 : 112, sm: 112 },
                                        flexShrink: 0,
                                    }}
                                    options={RESOLUTION_OPTIONS}
                                    getOptionDisabled={(o) => disabledResolutions.includes(o.value)}
                                    value={null}
                                    onChange={(resolution) => onResolve(task.id, resolution)}
                                    label="Status"
                                />
                            </Box>
                        </Box>
                    )}
                    {task.setting_remarks && (
                        <>
                            <Divider sx={{ mx: -1.5 }} />
                            <Box sx={{ height: 56 }}>
                                <MarkdownEditor
                                    content={stepRemarksEditor.content}
                                    focused={stepRemarksEditor.focused}
                                    onChange={stepRemarksEditor.setContent}
                                    onFocus={stepRemarksEditor.handleFocus}
                                    onBlur={stepRemarksEditor.handleBlur}
                                    onEnterEdit={stepRemarksEditor.focusTextarea}
                                    textareaRef={stepRemarksEditor.textareaRef}
                                    placeholder="No remarks yet"
                                    editingPlaceholder="Start typing remarks..."
                                    preserveLineBreaks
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
                        </>
                    )}
                </Box>
            </AccordionDetails>
            <ConfirmDialog
                isOpen={doerConfirm.pending !== null}
                description={doerPickConfirmMessage(doerConfirm.pending?.value)}
                onCancel={doerConfirm.cancel}
                onConfirm={doerConfirm.confirm}
            />
        </>
    );
}
