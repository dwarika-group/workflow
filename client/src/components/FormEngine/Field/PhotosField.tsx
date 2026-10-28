import type { ReactNode } from 'react';
import UploadIcon from '@mui/icons-material/PhotoLibraryTwoTone';
import { UploadField } from './UploadField';
import type { FormFieldSchema } from '../FormEngine.types';

export interface PhotosFieldProps {
    field: FormFieldSchema;
    value: string[];
    uploading: boolean;
    error: string;
    disabled?: boolean;
    onAdd: (files: File[]) => void;
    onRemove: (url: string) => void;
    renderThumb: (url: string, onRemove: () => void) => ReactNode;
}

export function PhotosField({ renderThumb, ...props }: PhotosFieldProps) {
    return (
        <UploadField
            {...props}
            accept="image/jpeg,image/png,image/webp,image/heic,image/heif"
            icon={<UploadIcon />}
            renderItem={(url, _index, onRemove) => renderThumb(url, onRemove)}
        />
    );
}
