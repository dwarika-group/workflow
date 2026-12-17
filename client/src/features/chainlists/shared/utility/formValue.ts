import type { RowFormValue } from 'features/chainlists/shared/series/Task.types';

export const formTextValue = (data: RowFormValue): string | string[] =>
    Array.isArray(data) ? data.map((value) => (typeof value === 'string' ? value : value.name)) : data;
