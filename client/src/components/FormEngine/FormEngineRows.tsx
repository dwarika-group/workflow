import { Stack } from '@mui/material';
import { FieldRow } from 'components/FieldRow';
import { groupIndicesByRow } from './FormEngine.model';
import { FormField } from './Field';
import type { FormFieldProps } from './Field';
import type { FormFieldConfig } from './FormEngine.types';
import { APP_SPACING } from 'config/theme';

export interface FormEngineRowsProps {
    form: FormFieldConfig[];
    getFormFieldProps: (index: number, field: FormFieldConfig) => Omit<FormFieldProps, 'field'>;
}

export function FormEngineRows({ form, getFormFieldProps }: FormEngineRowsProps) {
    return (
        <Stack spacing={APP_SPACING}>
            {groupIndicesByRow(form).map((group) => (
                <FieldRow key={group.join('-')} columns={group.length}>
                    {group.map((index) => {
                        const field = form[index];
                        return <FormField key={index} field={field} {...getFormFieldProps(index, field)} />;
                    })}
                </FieldRow>
            ))}
        </Stack>
    );
}
