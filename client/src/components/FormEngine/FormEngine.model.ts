import type { FormFieldConfig } from './FormEngine.types';

export const FORM_RESPONSE_MAX_CHARS = 25;

export function groupIndicesByRow(form: Pick<FormFieldConfig, 'row'>[]): number[][] {
    const groups: number[][] = [];
    let currentRow: number | undefined;
    form.forEach((field, index) => {
        if (field.row !== undefined && field.row === currentRow) {
            groups[groups.length - 1].push(index);
        } else {
            groups.push([index]);
            currentRow = field.row;
        }
    });
    return groups;
}
