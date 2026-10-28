import type { ReactNode } from 'react';
import { Box, CircularProgress } from '@mui/material';
import { alpha } from '@mui/material/styles';
import type { Theme } from '@mui/material/styles';
import DeleteIcon from '@mui/icons-material/DeleteTwoTone';
import { TooltipButton } from 'components';
import { useProtectedFile } from 'hooks/useProtectedFile';
import { ContentDialog, FieldValidity } from 'components';
import { FormEngineRows, usePdfPageThumbnail, validateFillField } from 'components/FormEngine';
import type { FillFormDialogProps } from './FillFormDialog.types';
import { useFillFormDialogViewModel } from './FillFormDialog.viewmodel';

function OverlayIcon({ children }: { children: ReactNode }) {
    return (
        <Box
            component="span"
            sx={{
                width: 56,
                height: 56,
                display: 'inline-flex',
                alignItems: 'center',
                justifyContent: 'center',
                border: '1px solid',
                borderColor: (theme: Theme) => alpha(theme.palette.text.primary, 0.23),
                borderRadius: 1,
                bgcolor: 'searchBar.background',
                '&:hover': { borderColor: 'text.primary' },
            }}
        >
            {children}
        </Box>
    );
}

function ThumbBox({ previewUrl, onRemove, label }: { previewUrl?: string; onRemove: () => void; label: string }) {
    return (
        <Box sx={{ position: 'relative', width: 112, height: 112, flexShrink: 0 }}>
            <Box
                sx={{
                    width: '100%',
                    height: '100%',
                    borderRadius: 1,
                    overflow: 'hidden',
                    bgcolor: 'action.hover',
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'center',
                }}
            >
                {previewUrl ? (
                    <Box
                        component="img"
                        src={previewUrl}
                        alt=""
                        sx={{ width: '100%', height: '100%', objectFit: 'cover' }}
                    />
                ) : (
                    <CircularProgress size={20} />
                )}
            </Box>
            <Box sx={{ position: 'absolute', top: 4, right: 4, transform: 'scale(0.6)', transformOrigin: 'top right' }}>
                <OverlayIcon>
                    <TooltipButton label="Delete" aria-label={label} color="error" onClick={onRemove} sx={{ p: 0.5 }}>
                        <DeleteIcon sx={{ fontSize: '2rem' }} />
                    </TooltipButton>
                </OverlayIcon>
            </Box>
        </Box>
    );
}

function PhotoThumb({ url, onRemove }: { url: string; onRemove: () => void }) {
    const previewUrl = useProtectedFile(url);
    return <ThumbBox previewUrl={previewUrl} onRemove={onRemove} label="remove photo" />;
}

function DocumentItem({ url, onRemove }: { url: string; onRemove: () => void }) {
    const fileUrl = useProtectedFile(url);
    const previewUrl = usePdfPageThumbnail(fileUrl);
    return <ThumbBox previewUrl={previewUrl} onRemove={onRemove} label="remove document" />;
}

export default function FillFormDialog(props: FillFormDialogProps) {
    const { isOpen, schema, onCancel } = props;
    const { values, errors, uploading, saving, handleChange, handleFilesAdd, handleFileRemove, handleSave } =
        useFillFormDialogViewModel(props);

    const allValid = schema.length > 0 && schema.every((field, i) => validateFillField(field, values[i]) === '');

    return (
        <ContentDialog
            isOpen={isOpen}
            title="Form submit"
            type="create"
            onCancel={onCancel}
            onConfirm={handleSave}
            confirmDisabled={saving}
        >
            <FieldValidity valid={allValid} />
            <FormEngineRows
                schema={schema}
                getFormFieldProps={(index) => ({
                    value: values[index] ?? '',
                    error: errors[index] ?? '',
                    autoFocus: index === 0,
                    onChange: (value: string) => handleChange(index, value),
                    uploading: uploading[index] ?? false,
                    onFilesAdd: (files: File[]) => handleFilesAdd(index, files),
                    onFileRemove: (url: string) => handleFileRemove(index, url),
                    renderPhotoThumb: (url, onRemove) => <PhotoThumb key={url} url={url} onRemove={onRemove} />,
                    renderDocumentThumb: (url, _docIndex, onRemove) => (
                        <DocumentItem key={url} url={url} onRemove={onRemove} />
                    ),
                })}
            />
        </ContentDialog>
    );
}
