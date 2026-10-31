import type { FormFieldType } from 'components/FormEngine';

export interface RowFormField {
    type: FormFieldType;
    label: string;
    data: string | string[];
}

export interface RowFormFieldInput {
    label: string;
    data: string | string[];
}

export type PointResolution = 'COMPLETED' | 'CANCELLED';

export type DoerChoice = { choice: 'DOER'; employee_id: string } | { choice: 'EVERYONE' } | { choice: 'SKIP' };

export type TaskAttachment =
    { type: 'photo'; url: string } | { type: 'document'; url: string } | { type: 'location'; lat: number; lng: number };
