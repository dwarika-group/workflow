import type { KeyboardEvent } from 'react';
import { InputAdornment, Stack, TextField } from '@mui/material';
import DeleteIcon from '@mui/icons-material/DeleteTwoTone';
import { TooltipButton } from 'components';
import { OptionPicker, ContentDialog, ContentDialogRowList, useContentDialogField, DirtyReporter } from 'components';
import { fieldErrorProps } from 'utils/fieldErrors';
import type { DiscreditDialogProps, DiscreditInput } from './DiscreditDialog.types';
import { POINT_OPTIONS, MIN_NOTE_CHARS } from './DiscreditDialog.model';
import { useDiscreditDialogViewModel } from './DiscreditDialog.viewmodel';
import { APP_SPACING } from 'config/theme';

interface DiscreditRowProps {
    index: number;
    input: DiscreditInput;
    canRemove: boolean;
    error: boolean;
    serverErrors?: Record<string, string>;
    onTextChange: (index: number, value: string) => void;
    onPointsChange: (index: number, value: number) => void;
    onRemove: (index: number) => void;
    onKeyDown: (e: KeyboardEvent<HTMLDivElement>, index: number) => void;
    setInputRef: (index: number, el: HTMLInputElement | null) => void;
}

function DiscreditRow({
    index,
    input,
    canRemove,
    error,
    serverErrors,
    onTextChange,
    onPointsChange,
    onRemove,
    onKeyDown,
    setInputRef,
}: DiscreditRowProps) {
    useContentDialogField(input.text.trim().length >= MIN_NOTE_CHARS);

    return (
        <Stack direction="row" spacing={APP_SPACING} sx={{ alignItems: 'flex-start' }}>
            <OptionPicker<number>
                sx={{ width: 112, flexShrink: 0 }}
                options={POINT_OPTIONS}
                value={input.points}
                onChange={(v) => onPointsChange(index, v)}
                label={`Points ${index + 1}`}
                required
                {...fieldErrorProps(serverErrors, 'points', false, '')}
            />
            <TextField
                required
                {...fieldErrorProps(
                    serverErrors,
                    'note',
                    error,
                    input.text.trim() ? `Must be at least ${MIN_NOTE_CHARS} characters.` : 'Please enter a note.',
                )}
                label={`Note ${index + 1}`}
                placeholder="eg. Missed shift without prior notice"
                value={input.text}
                inputRef={(el) => setInputRef(index, el)}
                onChange={(e) => onTextChange(index, e.target.value)}
                onKeyDown={(e) => onKeyDown(e, index)}
                sx={{ flex: 1 }}
                slotProps={{
                    htmlInput: { maxLength: 100 },
                    input: {
                        endAdornment: (
                            <InputAdornment position="end" sx={{ mr: -0.6 }}>
                                <TooltipButton
                                    label="Remove"
                                    disabled={!canRemove}
                                    aria-label="remove discredit"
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

export function DiscreditDialog({
    isOpen,
    title = 'Add discredit',
    initialInputs,
    forceEnable,
    isModify = false,
    serverFieldErrors,
    onClose,
    onSave,
}: DiscreditDialogProps) {
    const {
        rowsApi,
        initialInputsRef,
        rowServerErrors,
        handleTextChange,
        handlePointsChange,
        handleRemoveField,
        makeHandleSave,
    } = useDiscreditDialogViewModel(isOpen, initialInputs, isModify, serverFieldErrors);

    const handleSave = makeHandleSave(onSave);

    return (
        <ContentDialog
            isOpen={isOpen}
            title={title}
            type={isModify ? 'modify' : 'create'}
            skipDirtyCheck={forceEnable}
            onCancel={onClose}
            onConfirm={handleSave}
        >
            <DirtyReporter current={rowsApi.rows} initialRef={initialInputsRef} />
            <ContentDialogRowList
                rows={rowsApi.rows}
                scrollRef={rowsApi.scrollRef}
                innerRef={rowsApi.innerRef}
                renderRow={(inp, index) => (
                    <DiscreditRow
                        index={index}
                        input={inp}
                        canRemove={rowsApi.rows.length > 1}
                        error={rowsApi.rowErrors[index]}
                        serverErrors={rowServerErrors[index]}
                        onTextChange={handleTextChange}
                        onPointsChange={handlePointsChange}
                        onRemove={handleRemoveField}
                        onKeyDown={rowsApi.handleRowKeyDown}
                        setInputRef={(i, el) => {
                            rowsApi.inputRefs.current[i] = el;
                        }}
                    />
                )}
            />
        </ContentDialog>
    );
}
