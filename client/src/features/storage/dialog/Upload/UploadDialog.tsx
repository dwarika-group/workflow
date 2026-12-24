import { InputAdornment, TextField } from '@mui/material';
import UploadIcon from '@mui/icons-material/UploadFileTwoTone';
import { ContentDialog, FieldValidity, TooltipButton } from 'components';
import { uploadHelperText, uploadSummary } from './UploadDialog.model';
import type { UploadDialogProps } from './UploadDialog.types';
import { useUploadDialogViewModel } from './UploadDialog.viewmodel';

export default function UploadDialog(props: UploadDialogProps) {
    const { isOpen, left, onCancel } = props;
    const { files, problem, fileInputRef, openPicker, handlePick, handleSave } = useUploadDialogViewModel(props);

    return (
        <ContentDialog
            isOpen={isOpen}
            title="Upload files"
            confirmLabel="Upload"
            onCancel={onCancel}
            onConfirm={handleSave}
        >
            <FieldValidity valid={files.length > 0 && !problem} />
            <input ref={fileInputRef} type="file" multiple hidden onChange={handlePick} />
            <TextField
                fullWidth
                required
                label="Files"
                value={uploadSummary(files)}
                error={!!problem}
                helperText={uploadHelperText(problem, left)}
                slotProps={{
                    input: {
                        readOnly: true,
                        endAdornment: (
                            <InputAdornment position="end" sx={{ mr: -0.6 }}>
                                <TooltipButton label="Browse" onClick={openPicker}>
                                    <UploadIcon fontSize="inherit" />
                                </TooltipButton>
                            </InputAdornment>
                        ),
                    },
                }}
            />
        </ContentDialog>
    );
}
