import type { RowFormField } from 'features/chainlists/shared/series/Task.types';

export interface RowStartCardProps {
    projectId: string;
    row_id: string;
    serial_number: number;
    fields: RowFormField[];
    fieldsWidth: number;
    created_at: string;
    onDeleteFormPhoto?: (rowId: string, type: 'photo' | 'document', url: string) => void;
    onRemoveRow?: (rowId: string) => void;
    writeDisabled?: boolean;
}
