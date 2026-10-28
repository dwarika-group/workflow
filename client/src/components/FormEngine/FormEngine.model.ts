import type { FormFieldSchema } from './FormEngine.types';

export function groupIndicesByRow(schema: Pick<FormFieldSchema, 'row'>[]): number[][] {
    const groups: number[][] = [];
    let currentRow: number | undefined;
    schema.forEach((field, index) => {
        if (field.row !== undefined && field.row === currentRow) {
            groups[groups.length - 1].push(index);
        } else {
            groups.push([index]);
            currentRow = field.row;
        }
    });
    return groups;
}
