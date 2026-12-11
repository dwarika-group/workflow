import type { ReactNode } from 'react';
import { TextField } from '@mui/material';
import { OptionPicker } from 'components';
import { PhotosField } from './PhotosField';
import { DocumentsField } from './DocumentsField';
import { LocationField } from './LocationField';
import { DurationField } from './DurationField';
import { getFormResponseMaxChars } from '../FormEngine.model';
import type { FormFieldConfig, FieldValue } from '../FormEngine.types';

export interface FormFieldProps {
    field: FormFieldConfig;
    value: FieldValue;
    error?: string;
    disabled?: boolean;
    autoFocus?: boolean;
    onChange: (value: FieldValue) => void;
    uploading?: boolean;
    onFilesAdd?: (files: File[]) => void;
    onFileRemove?: (url: string) => void;
    renderPhotoThumb?: (url: string, onRemove: () => void) => ReactNode;
    renderDocumentThumb?: (url: string, index: number, onRemove: () => void) => ReactNode;
}

export function FormField({
    field,
    value,
    error = '',
    disabled = false,
    autoFocus = false,
    onChange,
    uploading = false,
    onFilesAdd,
    onFileRemove,
    renderPhotoThumb,
    renderDocumentThumb,
}: FormFieldProps) {
    if (field.type === 'location') {
        return <LocationField field={field} value={value} disabled={disabled} error={error} onChange={onChange} />;
    }

    if (field.type === 'photos') {
        return (
            <PhotosField
                field={field}
                value={Array.isArray(value) ? value : []}
                uploading={uploading}
                error={error}
                disabled={disabled}
                onAdd={(files) => onFilesAdd?.(files)}
                onRemove={(url) => onFileRemove?.(url)}
                renderThumb={(url, onRemove) => renderPhotoThumb?.(url, onRemove) ?? null}
            />
        );
    }

    if (field.type === 'documents') {
        return (
            <DocumentsField
                field={field}
                value={Array.isArray(value) ? value : []}
                uploading={uploading}
                error={error}
                disabled={disabled}
                onAdd={(files) => onFilesAdd?.(files)}
                onRemove={(url) => onFileRemove?.(url)}
                renderItem={(url, index, onRemove) => renderDocumentThumb?.(url, index, onRemove) ?? null}
            />
        );
    }

    if (field.type === 'options') {
        return (
            <OptionPicker
                fullWidth
                options={(field.options ?? []).map((o) => ({ label: String(o), value: String(o) }))}
                value={(typeof value === 'string' ? value : '') || null}
                onChange={(v) => onChange(v ?? '')}
                label={field.label}
                required={field.required === true}
                disabled={disabled}
                error={!!error}
                helperText={error}
            />
        );
    }

    if (field.type === 'duration') {
        return (
            <DurationField
                field={field}
                value={typeof value === 'string' ? value : ''}
                error={error}
                disabled={disabled}
                onChange={onChange}
            />
        );
    }

    return (
        <TextField
            required={field.required === true}
            fullWidth
            autoFocus={autoFocus}
            disabled={disabled}
            label={field.label}
            placeholder={field.hint}
            value={typeof value === 'string' ? value : ''}
            onChange={(e) =>
                onChange(
                    (field.type === 'number' && !field.decimal) || field.type === 'serial'
                        ? e.target.value.replace(/\D/g, '')
                        : e.target.value,
                )
            }
            error={!!error}
            helperText={error}
            slotProps={{
                htmlInput: {
                    maxLength: getFormResponseMaxChars(field),
                    inputMode:
                        field.type === 'number'
                            ? field.decimal
                                ? 'decimal'
                                : 'numeric'
                            : field.type === 'serial'
                              ? 'numeric'
                              : undefined,
                },
            }}
        />
    );
}
