import { useProtectedFile } from 'hooks/useProtectedFile';
import { ContentDialog, FieldValidity } from 'components';
import { FileThumb, FormEngineRows, usePdfPageThumbnail, validateFillField } from 'components/FormEngine';
import type { FillFormDialogProps } from './FillFormDialog.types';
import { useFillFormDialogViewModel } from './FillFormDialog.viewmodel';

function PhotoThumb({ url, onRemove }: { url: string; onRemove: () => void }) {
    const previewUrl = useProtectedFile(url);
    return <FileThumb previewUrl={previewUrl} onRemove={onRemove} label="remove photo" />;
}

function DocumentItem({ url, onRemove }: { url: string; onRemove: () => void }) {
    const fileUrl = useProtectedFile(url);
    const previewUrl = usePdfPageThumbnail(fileUrl);
    return <FileThumb previewUrl={previewUrl} onRemove={onRemove} label="remove document" />;
}

export default function FillFormDialog(props: FillFormDialogProps) {
    const { isOpen, form, onCancel } = props;
    const { values, errors, uploading, saving, handleChange, handleFilesAdd, handleFileRemove, handleSave } =
        useFillFormDialogViewModel(props);

    const allValid = form.length > 0 && form.every((field, i) => validateFillField(field, values[i]) === '');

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
                form={form}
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
