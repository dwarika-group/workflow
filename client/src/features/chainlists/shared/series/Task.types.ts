import type { FormFieldType } from 'components/FormEngine';
import type { ChainlistFile } from 'utils/attachmentUrl';

export type { ChainlistFile } from 'utils/attachmentUrl';

export type RowFormValue = string | (string | ChainlistFile)[];

export interface RowFormField {
    type: FormFieldType;
    label: string;
    data: RowFormValue;
}

export interface RowFormFieldInput {
    label: string;
    data: RowFormValue;
}

export type PointResolution = 'COMPLETED' | 'CANCELLED';

export type DoerChoice = { choice: 'DOER'; employee_id: string } | { choice: 'EVERYONE' } | { choice: 'SKIP' };

export type TaskAttachment =
    ChainlistFile | { type: 'location'; lat: number; lng: number; city?: string; area?: string };
