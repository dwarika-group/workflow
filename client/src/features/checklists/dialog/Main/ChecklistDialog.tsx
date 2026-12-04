import type { KeyboardEvent, ReactNode } from 'react';
import { TextField, Stack, InputAdornment } from '@mui/material';
import DeleteIcon from '@mui/icons-material/DeleteTwoTone';
import type { Dayjs } from 'dayjs';
import { TooltipButton } from 'components';
import {
    EmployeePicker,
    FrequencyPicker,
    PriorityPicker,
    DatePicker,
    ContentDialog,
    ContentDialogRowList,
    useContentDialogField,
    ContentDialogState,
    isFieldsValid,
} from 'components';
import { fieldErrorProps } from 'utils/fieldErrors';
import type { TaskProps, TaskInput, TaskPriority } from './ChecklistDialog.types';
import { spaceBetween, APP_SPACING } from 'config/theme';
import { MAX_TASK_CHARS, MIN_TASK_CHARS } from './ChecklistDialog.model';
import { useChecklistDialogViewModel } from './ChecklistDialog.viewmodel';

export interface TaskInputRowProps {
    index: number;
    value: string;
    priority?: TaskPriority;
    disabled?: boolean;
    error?: boolean;
    helperText?: string;
    actionEnabled: boolean;
    actionLabel?: string;
    actionIcon?: ReactNode;
    onChange?: (index: number, value: string) => void;
    onPriorityChange?: (index: number, priority: TaskPriority) => void;
    onKeyDown?: (e: KeyboardEvent<HTMLDivElement>, index: number) => void;
    onAction: (index: number) => void;
    setInputRef?: (index: number, el: HTMLInputElement | null) => void;
}

export function TaskInputRow({
    index,
    value,
    priority,
    disabled = false,
    error = false,
    helperText = '',
    actionEnabled,
    actionLabel = 'Remove',
    actionIcon = <DeleteIcon fontSize="inherit" />,
    onChange,
    onPriorityChange,
    onKeyDown,
    onAction,
    setInputRef,
}: TaskInputRowProps) {
    useContentDialogField(disabled || value.trim().length >= MIN_TASK_CHARS);

    return (
        <Stack direction="row" spacing={APP_SPACING} sx={{ alignItems: 'flex-start' }}>
            {priority !== undefined && (
                <PriorityPicker
                    sx={{ width: 112, flexShrink: 0 }}
                    value={priority}
                    disabled={disabled}
                    onChange={(v) => onPriorityChange?.(index, v)}
                    label={`Priority ${index + 1}`}
                    required
                />
            )}
            <TextField
                required={!disabled}
                disabled={disabled}
                error={error}
                helperText={helperText}
                fullWidth
                label={`Task ${index + 1}`}
                variant="outlined"
                placeholder="eg. Submit quarterly compliance report"
                value={value}
                inputRef={setInputRef ? (el) => setInputRef(index, el) : undefined}
                onChange={onChange ? (e) => onChange(index, e.target.value) : undefined}
                onKeyDown={onKeyDown ? (e) => onKeyDown(e, index) : undefined}
                sx={{ flex: 1 }}
                slotProps={{
                    htmlInput: { maxLength: MAX_TASK_CHARS },
                    input: {
                        endAdornment: (
                            <InputAdornment position="end" sx={{ mr: -0.6 }}>
                                <TooltipButton
                                    label={actionLabel}
                                    disabled={!actionEnabled}
                                    aria-label={actionLabel.toLowerCase()}
                                    color="error"
                                    onClick={() => onAction(index)}
                                    onMouseDown={(e) => e.preventDefault()}
                                >
                                    {actionIcon}
                                </TooltipButton>
                            </InputAdornment>
                        ),
                    },
                }}
            />
        </Stack>
    );
}

export default function ChecklistDialog({
    isOpen,
    typeId,
    textData,
    initialData,
    serverFieldErrors,
    onConfirm,
    onCancel,
}: TaskProps) {
    const {
        lockedDoer,
        isRepeating,
        isDelegated,
        doer,
        setDoer,
        doerError,
        setDoerError,
        frequency,
        setFrequency,
        frequencyError,
        setFrequencyError,
        rowsApi,
        date,
        setDate,
        onLeaveIds,
        offDutyIds,
        filterIds,
        isDateClosed,
        shouldDisableDate,
        planningRange,
        dateInRange,
        duplicateRows,
        exceedsAssignmentLimit,
        textDataRef,
        initialFormRef,
        currentForm,
        rowServerErrors,
        sharedServerErrors,
        clearSharedServerError,
        handleInputChange,
        handlePriorityChange,
        handleRemoveField,
        makeHandleConfirm,
        preparing,
    } = useChecklistDialogViewModel({ typeId, textData, initialData, isOpen, serverFieldErrors });

    const handleConfirm = makeHandleConfirm(onConfirm);

    return (
        <ContentDialog
            isOpen={isOpen}
            // eslint-disable-next-line react-hooks/refs
            title={textDataRef.current.title}
            type="create"
            onCancel={onCancel}
            onConfirm={handleConfirm}
            confirmDisabled={preparing}
            cancelDisabled={preparing}
        >
            <ContentDialogState
                valid={isFieldsValid([
                    !isDelegated || doer.length > 0,
                    !isRepeating || !!frequency,
                    !duplicateRows.some(Boolean) && !exceedsAssignmentLimit,
                    dateInRange && !isDateClosed && onLeaveIds.length === 0 && offDutyIds.length === 0,
                ])}
                current={currentForm}
                initialRef={initialFormRef}
            />
            <Stack spacing={APP_SPACING}>
                {isDelegated ? (
                    <EmployeePicker
                        pickerMode="multiple"
                        value={doer}
                        onChange={(v) => {
                            setDoer(v);
                            setDoerError(false);
                            clearSharedServerError('doer_id');
                        }}
                        label="Doers"
                        required
                        error={
                            doerError ||
                            onLeaveIds.length > 0 ||
                            offDutyIds.length > 0 ||
                            !!sharedServerErrors.doer_id ||
                            exceedsAssignmentLimit
                        }
                        helperText={
                            sharedServerErrors.doer_id ??
                            (exceedsAssignmentLimit
                                ? 'Save up to 100 task assignments at a time.'
                                : doerError
                                  ? 'No doers were selected.'
                                  : '')
                        }
                        filterIds={filterIds}
                    />
                ) : (
                    <EmployeePicker
                        pickerMode="single"
                        displayMode="preview"
                        value={lockedDoer ?? null}
                        onChange={() => {}}
                        label="Doer"
                        required
                    />
                )}
                <Stack
                    direction={{ xs: 'column', sm: 'row' }}
                    sx={{ ...spaceBetween, alignItems: { xs: 'stretch', sm: 'flex-start' }, gap: APP_SPACING }}
                >
                    <FrequencyPicker
                        sx={{ flex: 1 }}
                        value={isRepeating ? frequency : null}
                        onChange={(v) => {
                            setFrequency(v);
                            setFrequencyError(false);
                            clearSharedServerError('frequency');
                        }}
                        label="Frequency"
                        required
                        disabled={!isRepeating}
                        {...fieldErrorProps(sharedServerErrors, 'frequency', frequencyError, '')}
                    />
                    <DatePicker
                        {...planningRange}
                        shouldDisableDate={shouldDisableDate}
                        value={date}
                        onChange={(v: Dayjs | null) => {
                            setDate(v);
                            clearSharedServerError('planned_at');
                        }}
                        sx={{ flex: 1 }}
                        slotProps={{
                            textField: {
                                error:
                                    (!!date && !dateInRange) ||
                                    isDateClosed ||
                                    onLeaveIds.length > 0 ||
                                    offDutyIds.length > 0 ||
                                    !!sharedServerErrors.planned_at,
                                helperText:
                                    sharedServerErrors.planned_at ??
                                    (isDateClosed
                                        ? 'Office is closed that day.'
                                        : onLeaveIds.length > 0
                                          ? isDelegated
                                              ? 'Some doers are on leave that day.'
                                              : 'You are on leave that day.'
                                          : offDutyIds.length > 0
                                            ? isDelegated
                                                ? 'Some doers are not available.'
                                                : 'You are not available.'
                                            : date && !dateInRange
                                              ? 'Choose an available date.'
                                              : ''),
                            },
                        }}
                    />
                </Stack>
                <ContentDialogRowList
                    rows={rowsApi.rows}
                    scrollRef={rowsApi.scrollRef}
                    innerRef={rowsApi.innerRef}
                    renderRow={(input: TaskInput, index) => (
                        <TaskInputRow
                            index={index}
                            value={input.text}
                            priority={input.priority}
                            actionEnabled={rowsApi.rows.length > 1}
                            {...fieldErrorProps(
                                rowServerErrors[index],
                                'name',
                                rowsApi.rowErrors[index] || duplicateRows[index],
                                duplicateRows[index]
                                    ? 'This task is already in the form.'
                                    : input.text.trim()
                                      ? `Must be at least ${MIN_TASK_CHARS} characters.`
                                      : 'Please enter a task.',
                            )}
                            onChange={handleInputChange}
                            onPriorityChange={handlePriorityChange}
                            onKeyDown={rowsApi.handleRowKeyDown}
                            onAction={handleRemoveField}
                            setInputRef={(i, el) => {
                                rowsApi.inputRefs.current[i] = el;
                            }}
                        />
                    )}
                />
            </Stack>
        </ContentDialog>
    );
}
