import { useProtectedFile } from 'hooks/useProtectedFile';
import { ContentDialog, FieldValidity } from '../ContentDialog';
import { FileThumb, FormEngineRows, usePdfPageThumbnail, validateFillField } from 'components/FormEngine';
import type { FormSubmitFieldsProps } from './FormSubmitDialog.types';
import { useFormSubmitDialogViewModel } from './FormSubmitDialog.viewmodel';

function PhotoThumb({ url, onRemove }: { url: string; onRemove: () => void }) {
    const previewUrl = useProtectedFile(url);
    return <FileThumb previewUrl={previewUrl} onRemove={onRemove} label="remove photo" />;
}

function DocumentItem({ url, onRemove }: { url: string; onRemove: () => void }) {
    const fileUrl = useProtectedFile(url);
    const previewUrl = usePdfPageThumbnail(fileUrl);
    return <FileThumb previewUrl={previewUrl} onRemove={onRemove} label="remove document" />;
}

export default function FormSubmitFields(props: FormSubmitFieldsProps) {
    const { form, onCancel, title, readOnly } = props;
    const { values, errors, uploading, saving, handleChange, handleFilesAdd, handleFileRemove, handleSave } =
        useFormSubmitDialogViewModel(props);

    const allValid = form.length > 0 && form.every((field, i) => validateFillField(field, values[i]) === '');

    return (
        <ContentDialog
            isOpen
            title={title}
            type="create"
            onCancel={onCancel}
            onConfirm={readOnly ? undefined : handleSave}
            confirmDisabled={saving || readOnly}
            cancelDisabled={saving}
        >
            <FieldValidity valid={allValid} />
            <FormEngineRows
                form={form}
                getFormFieldProps={(index) => ({
                    value: values[index] ?? '',
                    disabled: readOnly,
                    error: errors[index] ?? '',
                    autoFocus: index === 0,
                    onChange: (value) => handleChange(index, value),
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
