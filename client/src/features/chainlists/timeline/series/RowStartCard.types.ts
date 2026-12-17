import type { RowFormField, ChainlistFile } from 'features/chainlists/shared/series/Task.types';

export interface RowStartCardProps {
    projectId: string;
    blueprintId: string;
    row_id: string;
    serial_number: number;
    fields: RowFormField[];
    fieldsWidth: number;
    created_at: string;
    onDeleteFormPhoto?: (rowId: string, file: ChainlistFile) => void;
    onRemoveRow?: (rowId: string) => void;
    writeDisabled?: boolean;
}
