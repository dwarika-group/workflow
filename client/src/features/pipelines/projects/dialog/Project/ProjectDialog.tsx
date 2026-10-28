import type { KeyboardEvent } from 'react';
import { InputAdornment, Stack, TextField } from '@mui/material';
import DeleteIcon from '@mui/icons-material/DeleteTwoTone';
import { TooltipButton } from 'components';
import {
    OptionPicker,
    ContentDialog,
    ContentDialogRowList,
    ContentDialogState,
    isFieldsValid,
    useContentDialogField,
} from 'components';
import { fieldErrorProps } from 'utils/fieldErrors';
import type { ProjectDialogProps, ProjectRowInput } from './ProjectDialog.types';
import { NAME_MIN_CHARS, NAME_MAX_CHARS, MAX_START_NUMBER } from './ProjectDialog.model';
import { useProjectDialogViewModel } from './ProjectDialog.viewmodel';
import { APP_SPACING } from 'config/theme';

const startNumberFieldSx = {
    width: 112,
    flexShrink: 0,
    '& input[type=number]': { MozAppearance: 'textfield' },
    '& input[type=number]::-webkit-outer-spin-button': { WebkitAppearance: 'none', m: 0 },
    '& input[type=number]::-webkit-inner-spin-button': { WebkitAppearance: 'none', m: 0 },
} as const;

interface ProjectNameRowProps {
    index: number;
    row: ProjectRowInput;
    canRemove: boolean;
    error: boolean;
    startNumberError: boolean;
    serverErrors?: Record<string, string>;
    indexed?: boolean;
    startNumberDisabled?: boolean;
    autoFocus?: boolean;
    onChange: (index: number, value: string) => void;
    onStartNumberChange: (index: number, value: number) => void;
    onKeyDown: (e: KeyboardEvent<HTMLDivElement>, index: number) => void;
    onRemove: (index: number) => void;
    setInputRef: (index: number, el: HTMLInputElement | null) => void;
}

function ProjectNameRow({
    index,
    row,
    canRemove,
    error,
    startNumberError,
    serverErrors,
    indexed = true,
    startNumberDisabled = false,
    autoFocus = false,
    onChange,
    onStartNumberChange,
    onKeyDown,
    onRemove,
    setInputRef,
}: ProjectNameRowProps) {
    useContentDialogField(
        row.name.trim().length >= NAME_MIN_CHARS &&
            row.name.trim().length <= NAME_MAX_CHARS &&
            Number.isInteger(row.start_number) &&
            row.start_number >= 1 &&
            row.start_number <= MAX_START_NUMBER,
    );

    return (
        <Stack direction="row" spacing={APP_SPACING} sx={{ alignItems: 'flex-start' }}>
            <TextField
                required
                type="number"
                label={indexed ? `Start No. ${index + 1}` : 'Start'}
                placeholder="eg. 1"
                sx={startNumberFieldSx}
                value={Number.isNaN(row.start_number) ? '' : row.start_number}
                onChange={(e) => onStartNumberChange(index, e.target.value === '' ? NaN : Number(e.target.value))}
                {...fieldErrorProps(
                    serverErrors,
                    'start_number',
                    startNumberError,
                    `1–${MAX_START_NUMBER.toLocaleString()}.`,
                )}
                disabled={startNumberDisabled}
                slotProps={{ htmlInput: { min: 1, max: MAX_START_NUMBER, step: 1 } }}
            />
            <TextField
                required
                {...fieldErrorProps(
                    serverErrors,
                    'name',
                    error,
                    row.name.trim()
                        ? `Name must be between ${NAME_MIN_CHARS} and ${NAME_MAX_CHARS} characters.`
                        : 'Please enter a name.',
                )}
                fullWidth
                autoFocus={autoFocus}
                label={indexed ? `Name ${index + 1}` : 'Name'}
                placeholder="eg. Project X"
                value={row.name}
                inputRef={(el) => setInputRef(index, el)}
                onChange={(e) => onChange(index, e.target.value)}
                onKeyDown={(e) => onKeyDown(e, index)}
                slotProps={{
                    htmlInput: { maxLength: NAME_MAX_CHARS },
                    input: {
                        endAdornment: (
                            <InputAdornment position="end" sx={{ mr: -0.6 }}>
                                <TooltipButton
                                    label="Remove"
                                    disabled={!canRemove}
                                    aria-label="remove name"
                                    color="error"
                                    onClick={() => onRemove(index)}
                                    onMouseDown={(e) => e.preventDefault()}
                                >
                                    <DeleteIcon fontSize="inherit" />
                                </TooltipButton>
                            </InputAdornment>
                        ),
                    },
                }}
            />
        </Stack>
    );
}

export default function ProjectDialog(props: ProjectDialogProps) {
    const { isOpen, blueprintOptions, onCancel } = props;
    const {
        blueprintId,
        setBlueprintId,
        rowsApi,
        startNumberErrors,
        blueprintIdError,
        setBlueprintIdError,
        rowServerErrors,
        blueprintIdServerError,
        setBlueprintIdServerError,
        initialRef,
        handleInputChange,
        handleStartNumberChange,
        handleRemoveField,
        handleSave,
    } = useProjectDialogViewModel(props);

    return (
        <ContentDialog isOpen={isOpen} title="Create project" type="create" onCancel={onCancel} onConfirm={handleSave}>
            <ContentDialogState
                valid={isFieldsValid([
                    !!blueprintId,
                    rowsApi.rows.every(
                        (r) => r.name.trim().length >= NAME_MIN_CHARS && r.name.trim().length <= NAME_MAX_CHARS,
                    ),
                    rowsApi.rows.every(
                        (r) =>
                            Number.isInteger(r.start_number) &&
                            r.start_number >= 1 &&
                            r.start_number <= MAX_START_NUMBER,
                    ),
                ])}
                current={{ blueprintId, rows: rowsApi.rows }}
                initialRef={initialRef}
            />
            <Stack spacing={APP_SPACING}>
                <OptionPicker
                    fullWidth
                    options={blueprintOptions}
                    value={blueprintId || null}
                    onChange={(v) => {
                        setBlueprintId(v);
                        if (blueprintIdError) setBlueprintIdError(false);
                        if (blueprintIdServerError) setBlueprintIdServerError(undefined);
                    }}
                    label="Blueprint"
                    required
                    {...fieldErrorProps(
                        { blueprint_id: blueprintIdServerError },
                        'blueprint_id',
                        blueprintIdError,
                        'Please select a blueprint.',
                    )}
                />
                <ContentDialogRowList
                    rows={rowsApi.rows}
                    scrollRef={rowsApi.scrollRef}
                    innerRef={rowsApi.innerRef}
                    renderRow={(row, index) => (
                        <ProjectNameRow
                            index={index}
                            row={row}
                            canRemove={rowsApi.rows.length > 1}
                            error={rowsApi.rowErrors[index]}
                            startNumberError={startNumberErrors[index]}
                            serverErrors={rowServerErrors[index]}
                            onChange={handleInputChange}
                            onStartNumberChange={handleStartNumberChange}
                            onKeyDown={rowsApi.handleRowKeyDown}
                            onRemove={handleRemoveField}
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
