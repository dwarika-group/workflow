import { Box, CircularProgress, InputAdornment, TextField } from '@mui/material';
import type { KeyboardEvent } from 'react';
import UploadIcon from '@mui/icons-material/UploadFileTwoTone';
import DeleteDocIcon from '@mui/icons-material/DeleteTwoTone';
import PreviewIcon from '@mui/icons-material/VisibilityTwoTone';
import { TooltipButton, ContentDialogRowList } from 'components';
import type { RecordEntry } from 'providers/EmployeeProvider';
import { fieldErrorProps } from 'utils/fieldErrors';
import { RECORD_LIST_MAX_HEIGHT } from './EmployeeDialog.model';
import type { EmployeeDialogViewModel } from './EmployeeDialog.viewmodel';
import { APP_SPACING } from 'config/theme';

function RecordFieldAdornment({
    url,
    loading,
    hasPending,
    isView,
    onPreview,
    onUpload,
}: {
    url: string;
    loading: boolean;
    hasPending: boolean;
    isView: boolean;
    onPreview: () => void;
    onUpload: () => void;
}) {
    if (loading) {
        return (
            <InputAdornment position="end" sx={{ mr: -0.6 }}>
                <TooltipButton label="Loading" aria-label="loading" disabled>
                    <CircularProgress size={18} />
                </TooltipButton>
            </InputAdornment>
        );
    }
    if (url || hasPending) {
        return (
            <InputAdornment position="end" sx={{ mr: -0.6 }}>
                <TooltipButton label="Preview" onClick={onPreview}>
                    <PreviewIcon fontSize="inherit" />
                </TooltipButton>
            </InputAdornment>
        );
    }
    if (isView) return null;
    return (
        <InputAdornment position="end" sx={{ mr: -0.6 }}>
            <TooltipButton label="Upload" onClick={onUpload}>
                <UploadIcon fontSize="inherit" />
            </TooltipButton>
        </InputAdornment>
    );
}

function RecordRowFields({
    value,
    onChange,
    onRemove,
    removeDisabled,
    disabled,
    index,
    loading,
    hasPending,
    error,
    serverErrors,
    onPreview,
    onUpload,
    onKeyDown,
    inputRef,
}: {
    value: RecordEntry;
    onChange: (next: RecordEntry) => void;
    onRemove: () => void;
    removeDisabled: boolean;
    disabled: boolean;
    index: number;
    loading: boolean;
    hasPending: boolean;
    error?: boolean;
    serverErrors?: Record<string, string>;
    onPreview: () => void;
    onUpload: () => void;
    onKeyDown: (e: KeyboardEvent<HTMLDivElement>) => void;
    inputRef: (el: HTMLInputElement | null) => void;
}) {
    const n = index + 1;
    const nameError = !!error && !value.name.trim();
    const numberError = !!error && !value.number.trim();

    return (
        <Box sx={{ display: 'grid', gridTemplateColumns: { xs: '1fr', sm: '1fr 1fr' }, gap: APP_SPACING, flex: 1 }}>
            <TextField
                label={`Name ${n}`}
                required={!disabled}
                placeholder="eg. PAN Card"
                value={value.name}
                disabled={disabled}
                {...fieldErrorProps(serverErrors, 'name', nameError, 'Please enter a name.')}
                inputRef={inputRef}
                slotProps={{ htmlInput: { maxLength: 50 } }}
                onChange={(e) => onChange({ ...value, name: e.target.value })}
                onKeyDown={onKeyDown}
            />
            <TextField
                label={`Number ${n}`}
                required={!disabled}
                placeholder="eg. ABCDE1234F"
                value={value.number}
                disabled={disabled}
                {...fieldErrorProps(serverErrors, 'number', numberError, 'Please enter a record number.')}
                slotProps={{
                    htmlInput: { maxLength: 50 },
                    input: {
                        endAdornment: (
                            <>
                                <RecordFieldAdornment
                                    url={value.url ?? ''}
                                    loading={loading}
                                    hasPending={hasPending}
                                    isView={disabled}
                                    onPreview={onPreview}
                                    onUpload={onUpload}
                                />
                                {!disabled && (
                                    <InputAdornment position="end" sx={{ ml: 0.6, mr: -0.6 }}>
                                        <TooltipButton
                                            label="Remove"
                                            color="error"
                                            disabled={removeDisabled}
                                            onClick={onRemove}
                                        >
                                            <DeleteDocIcon fontSize="inherit" />
                                        </TooltipButton>
                                    </InputAdornment>
                                )}
                            </>
                        ),
                    },
                }}
                onChange={(e) => onChange({ ...value, number: e.target.value })}
                onKeyDown={onKeyDown}
            />
        </Box>
    );
}

export function EmployeeDialogRecordsTab({ vm }: { vm: EmployeeDialogViewModel }) {
    const {
        isView,
        recordFileInputRef,
        handleRecordUpload,
        recordsRowsApi,
        recordUploading,
        recordPreviewLoading,
        pendingRecordIndexes,
        rowServerErrors,
        clearRowServerError,
        handleRecordRowRemove,
        openRecordPreview,
        openRecordPicker,
    } = vm;

    return (
        <Box>
            <input ref={recordFileInputRef} type="file" accept="application/pdf" hidden onChange={handleRecordUpload} />
            <ContentDialogRowList
                rows={recordsRowsApi.rows}
                scrollRef={recordsRowsApi.scrollRef}
                innerRef={recordsRowsApi.innerRef}
                maxHeight={RECORD_LIST_MAX_HEIGHT}
                emptyText="No records"
                renderRow={(entry, index) => (
                    <RecordRowFields
                        value={entry}
                        onChange={(next) => {
                            recordsRowsApi.setRowAt(index, next);
                            if (recordsRowsApi.rowErrors[index]) {
                                recordsRowsApi.setRowErrors((prev) => prev.map((e, i) => (i === index ? false : e)));
                            }
                            clearRowServerError('records', index);
                        }}
                        onRemove={() => handleRecordRowRemove(index)}
                        removeDisabled={isView}
                        disabled={isView}
                        index={index}
                        loading={!!recordUploading[index] || !!recordPreviewLoading[index]}
                        hasPending={!entry.id && pendingRecordIndexes.has(index)}
                        error={recordsRowsApi.rowErrors[index]}
                        serverErrors={rowServerErrors.records?.[index]}
                        onPreview={() => openRecordPreview(index)}
                        onUpload={() => openRecordPicker(index)}
                        onKeyDown={(e) => recordsRowsApi.handleRowKeyDown(e, index)}
                        inputRef={(el) => {
                            recordsRowsApi.inputRefs.current[index] = el;
                        }}
                    />
                )}
            />
        </Box>
    );
}
