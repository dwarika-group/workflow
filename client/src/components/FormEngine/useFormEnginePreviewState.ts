import { useState } from 'react';
import { validateFillField, defaultValue } from './validateFillField';
import type { FormFieldSchema, FieldValue } from './FormEngine.types';
import type { FormFieldProps } from './Field';

export function useFormEnginePreviewState(schema: FormFieldSchema[]) {
    const [values, setValues] = useState<FieldValue[]>(() => schema.map(defaultValue));
    const [touched, setTouched] = useState<boolean[]>(() => schema.map(() => false));

    const handleChange = (index: number, value: string) => {
        setValues((prev) => prev.map((v, i) => (i === index ? value : v)));
        setTouched((prev) => prev.map((t, i) => (i === index ? true : t)));
    };

    const getFormFieldProps = (index: number, field: FormFieldSchema): Omit<FormFieldProps, 'field'> => {
        const value = values[index] ?? defaultValue(field);
        const isUpload = field.type === 'photos' || field.type === 'documents';
        return {
            value,
            error: !isUpload && touched[index] ? validateFillField(field, value) : '',
            disabled: isUpload,
            onChange: (v: string) => handleChange(index, v),
        };
    };

    return { getFormFieldProps };
}
