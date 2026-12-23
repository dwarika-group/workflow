import { CircularProgress, InputAdornment, TextField } from '@mui/material';
import type { KeyboardEvent } from 'react';
import UploadIcon from '@mui/icons-material/UploadFileTwoTone';
import DeleteScreensaverIcon from '@mui/icons-material/DeleteTwoTone';
import PreviewIcon from '@mui/icons-material/VisibilityTwoTone';
import { TooltipButton, ContentDialogRowList } from 'components';
import { fieldErrorProps } from 'utils/fieldErrors';
import { DEVICE_SCREENSAVER_NAME_MAX } from '@shared/device-screensavers';
import { SCREENSAVER_LIST_MAX_HEIGHT, screensaverRowMessage, screensaverRowRequired } from './DeviceDialog.model';
import type { DeviceScreensaverEntry } from './DeviceDialog.types';
import type { useDeviceDialogViewModel } from './DeviceDialog.viewmodel';

type DeviceDialogViewModel = ReturnType<typeof useDeviceDialogViewModel>;

function ScreensaverFieldAdornment({
    hasFile,
    loading,
    isView,
    onPreview,
    onUpload,
}: {
    hasFile: boolean;
    loading: boolean;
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
    if (hasFile) {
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

function ScreensaverRowField({
    value,
    index,
    required,
    errorText,
    disabled,
    hasFile,
    loading,
    error,
    serverErrors,
    onChange,
    onRemove,
    onPreview,
    onUpload,
    onKeyDown,
    inputRef,
}: {
    value: DeviceScreensaverEntry;
    index: number;
    required: boolean;
    errorText: string;
    disabled: boolean;
    hasFile: boolean;
    loading: boolean;
    error?: boolean;
    serverErrors?: Record<string, string>;
    onChange: (next: DeviceScreensaverEntry) => void;
    onRemove: () => void;
    onPreview: () => void;
    onUpload: () => void;
    onKeyDown: (e: KeyboardEvent<HTMLDivElement>) => void;
    inputRef: (el: HTMLInputElement | null) => void;
}) {
    return (
        <TextField
            fullWidth
            label={`Screensaver ${index + 1}`}
            required={!disabled && required}
            placeholder="eg. Welcome loop"
            value={value.name}
            disabled={disabled}
            {...fieldErrorProps(serverErrors, 'name', !!error && !!errorText, errorText)}
            inputRef={inputRef}
            slotProps={{
                htmlInput: { maxLength: DEVICE_SCREENSAVER_NAME_MAX },
                input: {
                    endAdornment: (
                        <>
                            <ScreensaverFieldAdornment
                                hasFile={hasFile}
                                loading={loading}
                                isView={disabled}
                                onPreview={onPreview}
                                onUpload={onUpload}
                            />
                            {!disabled && (
                                <InputAdornment position="end" sx={{ ml: 0.6, mr: -0.6 }}>
                                    <TooltipButton label="Remove" color="error" onClick={onRemove}>
                                        <DeleteScreensaverIcon fontSize="inherit" />
                                    </TooltipButton>
                                </InputAdornment>
                            )}
                        </>
                    ),
                },
            }}
            onChange={(e) => onChange({ ...value, name: e.target.value })}
            onKeyDown={onKeyDown}
        />
    );
}

export function DeviceDialogScreensavers({ vm }: { vm: DeviceDialogViewModel }) {
    const {
        isView,
        screensaverRowsApi,
        screensaverFileInputRef,
        pendingScreensaverIndexes,
        checkingScreensaverIndexes,
        serverScreensaverErrors,
        screensaverRowProblemsNow,
        screensaverPreviewLoading,
        screensaversLoading,
        openScreensaverPreview,
        openScreensaverPicker,
        handleScreensaverUpload,
        handleScreensaverRowRemove,
        handleScreensaverRowChange,
    } = vm;

    return (
        <>
            <input
                ref={screensaverFileInputRef}
                type="file"
                accept="video/mp4"
                hidden
                onChange={(e) => void handleScreensaverUpload(e)}
            />
            <ContentDialogRowList
                rows={screensaverRowsApi.rows}
                scrollRef={screensaverRowsApi.scrollRef}
                innerRef={screensaverRowsApi.innerRef}
                maxHeight={SCREENSAVER_LIST_MAX_HEIGHT}
                loading={screensaversLoading}
                loadingText="Loading screensavers..."
                emptyText="No screensavers"
                renderRow={(entry, index) => (
                    <ScreensaverRowField
                        value={entry}
                        index={index}
                        required={screensaverRowRequired(screensaverRowsApi.rows, pendingScreensaverIndexes, index)}
                        errorText={screensaverRowMessage(screensaverRowProblemsNow[index])}
                        disabled={isView}
                        hasFile={!!entry.data || pendingScreensaverIndexes.has(index)}
                        loading={checkingScreensaverIndexes.has(index) || !!screensaverPreviewLoading[index]}
                        error={screensaverRowsApi.rowErrors[index]}
                        serverErrors={serverScreensaverErrors[index]}
                        onChange={(next) => handleScreensaverRowChange(index, next)}
                        onRemove={() => handleScreensaverRowRemove(index)}
                        onPreview={() => openScreensaverPreview(index)}
                        onUpload={() => openScreensaverPicker(index)}
                        onKeyDown={(e) => screensaverRowsApi.handleRowKeyDown(e, index)}
                        inputRef={(el) => {
                            screensaverRowsApi.inputRefs.current[index] = el;
                        }}
                    />
                )}
            />
        </>
    );
}
