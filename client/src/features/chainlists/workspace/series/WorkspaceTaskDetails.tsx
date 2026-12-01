import { selectableTextSx } from 'hooks/useSelectableText';
import { Fragment, useRef } from 'react';
import type { ChangeEvent } from 'react';
import { AccordionDetails, Box, CircularProgress, Divider, Typography } from '@mui/material';
import PlannedIcon from '@mui/icons-material/QuestionMarkTwoTone';
import PreviewIcon from '@mui/icons-material/VisibilityTwoTone';
import UploadIcon from '@mui/icons-material/UploadFileTwoTone';
import RemoveIcon from '@mui/icons-material/DeleteTwoTone';
import { TooltipButton, StepSummary } from 'components';
import { PlainTextEditor, usePlainTextEditor } from 'components/PlainTextEditor';
import { OptionPicker } from 'components';
import { spaceBetween, APP_SPACING } from 'config/theme';
import { useTaskAttachmentsViewModel } from 'features/chainlists/timeline/series/TaskAttachments.viewmodel';
import { DoerChoiceControls } from 'features/chainlists/shared/series/DoerChoiceControls';
import { useAuthContext } from 'providers/AuthProvider';
import {
    formatTimelineDate,
    TIMESTAMP_COLUMN_WIDTH,
    STATUS_FIELD_WIDTH,
    COMPACT_STATUS_FIELD_WIDTH,
    RESOLUTION_OPTIONS,
    getDisabledResolutions,
    REMARKS_MAX_LENGTH,
    actionIconBoxSx,
} from 'features/chainlists/timeline/series/ProjectTaskRow.model';
import { TimelineDot } from 'features/chainlists/timeline/series/ProjectTaskRow';
import { useRowStartCardViewModel } from 'features/chainlists/timeline/series/RowStartCard.viewmodel';
import { useFieldsScroll } from 'features/chainlists/timeline/series/useFieldsScroll';
import type { ChainlistStep } from 'features/chainlists/shared/series/BlueprintItem.types';
import type { DoerChoice, PointResolution } from 'features/chainlists/shared/series/Task.types';
import type { WorkspaceTask } from './WorkspaceView.types';

interface WorkspaceTaskDetailsProps {
    task: WorkspaceTask;
    canWrite: boolean;
    writeDisabled?: boolean;
    doerChoicePending?: boolean;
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
    doerChoicePending,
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
    const { user } = useAuthContext();
    const canChooseDoer = task.can_choose_doer ?? task.planned_at === null;
    const canResolve =
        !!user &&
        task.planned_at !== null &&
        (task.chosen_doer_id ? task.chosen_doer_id === user.id : (step?.doer_ids?.includes(user.id) ?? !canChooseDoer));
    const showDoerChoice = step?.setting_choose_doer ?? canChooseDoer;
    const compactStatus = showDoerChoice || task.setting_file_upload !== 'DISABLED';
    const { textFields, hasAttachments, previewLoading, openPreview } = useRowStartCardViewModel({
        rowId: task.row_id,
        fields: task.form_data,
        onDeleteFormPhoto: canWrite ? onDeleteFormPhoto : undefined,
        removeDisabled: writeDisabled,
    });
    const { fieldsScrollRef } = useFieldsScroll();
    const remarksReadOnly = writeDisabled || doerChoicePending || !canResolve;
    const stepRemarksEditor = usePlainTextEditor({
        value: task.remarks ?? '',
        onSave: (value) => {
            if (!remarksReadOnly) onSaveRemarks(task.id, value);
        },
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
                        <StepSummary number={stepNumber} step={step} />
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
                                    <Typography
                                        variant="caption"
                                        component="p"
                                        data-selectable-text
                                        sx={{ m: 0, ...selectableTextSx }}
                                    >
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
                                            <Typography
                                                variant="caption"
                                                component="p"
                                                data-selectable-text
                                                sx={{ m: 0, ...selectableTextSx }}
                                            >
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
                    {task.setting_remarks && (
                        <>
                            <Box sx={{ height: 56 }}>
                                <PlainTextEditor
                                    content={stepRemarksEditor.content}
                                    focused={stepRemarksEditor.focused}
                                    onChange={stepRemarksEditor.setContent}
                                    onFocus={stepRemarksEditor.handleFocus}
                                    onBlur={stepRemarksEditor.handleBlur}
                                    onEnterEdit={stepRemarksEditor.focusTextarea}
                                    textareaRef={stepRemarksEditor.textareaRef}
                                    readOnly={remarksReadOnly}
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
                            <Divider sx={{ mx: -1.5 }} />
                        </>
                    )}
                    {showDoerChoice && (
                        <>
                            <DoerChoiceControls
                                doerIds={step?.doer_ids ?? []}
                                chosenDoerId={task.chosen_doer_id}
                                assigned={task.planned_at !== null}
                                readOnly={!canChooseDoer}
                                disabled={writeDisabled || doerChoicePending}
                                onChoose={(choice) => onChooseDoer(task.id, choice)}
                            />
                            <Divider sx={{ mx: -1.5 }} />
                        </>
                    )}
                    {(canResolve || canChooseDoer) && (
                        <Box sx={spaceBetween}>
                            <Box sx={{ width: TIMESTAMP_COLUMN_WIDTH, flexShrink: 0, minWidth: 0 }}>
                                <Box sx={{ display: 'flex', alignItems: 'center', gap: 0.75 }}>
                                    <TimelineDot
                                        color={task.planned_at ? 'info.main' : 'text.disabled'}
                                        icon={
                                            <PlannedIcon
                                                sx={{
                                                    fontSize: 12,
                                                    color: task.planned_at ? 'info.main' : 'text.disabled',
                                                }}
                                            />
                                        }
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
                                            disabled={writeDisabled || !task.planned_at || stepPreviewDisabled}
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
                                                disabled={writeDisabled || !canResolve || stepUploadDisabled}
                                            >
                                                {stepUploading ? <CircularProgress size={18} /> : <UploadIcon />}
                                            </TooltipButton>
                                        </Box>
                                        <input
                                            type="file"
                                            accept="image/jpeg,image/png,image/webp,image/heic,image/heif,application/pdf"
                                            multiple
                                            disabled={writeDisabled}
                                            hidden
                                            ref={fileInputRef}
                                            onChange={handleFileChange}
                                        />
                                    </>
                                )}
                                {!step?.setting_utility_mode && (
                                    <OptionPicker
                                        required
                                        sx={{
                                            width: {
                                                xs: compactStatus ? COMPACT_STATUS_FIELD_WIDTH : STATUS_FIELD_WIDTH,
                                                sm: STATUS_FIELD_WIDTH,
                                            },
                                            flexShrink: 0,
                                        }}
                                        options={RESOLUTION_OPTIONS}
                                        getOptionDisabled={(o) => disabledResolutions.includes(o.value)}
                                        disabled={writeDisabled || !canResolve || doerChoicePending}
                                        value={null}
                                        onChange={(resolution) => onResolve(task.id, resolution)}
                                        label="Status"
                                    />
                                )}
                            </Box>
                        </Box>
                    )}
                </Box>
            </AccordionDetails>
        </>
    );
}
