import { Box, Stack } from '@mui/material';
import { groupIndicesByRow } from './FormEngine.model';
import { FormField } from './Field';
import type { FormFieldProps } from './Field';
import type { FormFieldSchema } from './FormEngine.types';
import { APP_SPACING } from 'config/theme';

export interface FormEngineRowsProps {
    schema: FormFieldSchema[];
    getFormFieldProps: (index: number, field: FormFieldSchema) => Omit<FormFieldProps, 'field'>;
}

export function FormEngineRows({ schema, getFormFieldProps }: FormEngineRowsProps) {
    return (
        <Stack spacing={APP_SPACING}>
            {groupIndicesByRow(schema).map((group) => (
                <Stack key={group.join('-')} direction={{ xs: 'column', sm: 'row' }} spacing={APP_SPACING}>
                    {group.map((index) => {
                        const field = schema[index];
                        return (
                            <Box key={index} sx={{ flex: 1, minWidth: 0 }}>
                                <FormField field={field} {...getFormFieldProps(index, field)} />
                            </Box>
                        );
                    })}
                </Stack>
            ))}
        </Stack>
    );
}
