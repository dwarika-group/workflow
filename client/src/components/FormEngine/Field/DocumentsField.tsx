import type { ReactNode } from 'react';
import UploadIcon from '@mui/icons-material/PictureAsPdfTwoTone';
import { UploadField } from './UploadField';
import type { FormFieldConfig } from '../FormEngine.types';

export interface DocumentsFieldProps {
    field: FormFieldConfig;
    value: string[];
    uploading: boolean;
    error: string;
    disabled?: boolean;
    onAdd: (files: File[]) => void;
    onRemove: (url: string) => void;
    renderItem: (url: string, index: number, onRemove: () => void) => ReactNode;
}

export function DocumentsField(props: DocumentsFieldProps) {
    return <UploadField {...props} accept="application/pdf" icon={<UploadIcon />} />;
}
