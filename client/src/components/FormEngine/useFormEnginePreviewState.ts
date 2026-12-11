import { useState } from 'react';
import { validateFillField, defaultValue } from './validateFillField';
import type { FormFieldConfig, FieldValue } from './FormEngine.types';
import type { FormFieldProps } from './Field';

export function useFormEnginePreviewState(form: FormFieldConfig[]) {
    const [values, setValues] = useState<FieldValue[]>(() => form.map(defaultValue));
    const [touched, setTouched] = useState<boolean[]>(() => form.map(() => false));

    const handleChange = (index: number, value: FieldValue) => {
        setValues((prev) => prev.map((v, i) => (i === index ? value : v)));
        setTouched((prev) => prev.map((t, i) => (i === index ? true : t)));
    };

    const getFormFieldProps = (index: number, field: FormFieldConfig): Omit<FormFieldProps, 'field'> => {
        const value = values[index] ?? defaultValue(field);
        const isUpload = field.type === 'photos' || field.type === 'documents';
        return {
            value,
            error: !isUpload && touched[index] ? validateFillField(field, value) : '',
            disabled: isUpload,
            onChange: (v: FieldValue) => handleChange(index, v),
        };
    };

    return { getFormFieldProps };
}
