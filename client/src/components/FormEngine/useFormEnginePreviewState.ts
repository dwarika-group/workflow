import { useState } from 'react';
import { isCarriedValueValid } from './formSchema';
import { validateFillField, defaultValue } from './validateFillField';
import type { FormFieldConfig, FieldValue } from './FormEngine.types';
import type { FormFieldProps } from './Field';

export function useFormEnginePreviewState() {
    const [answers, setAnswers] = useState<Record<string, FieldValue>>({});
    const getFormFieldProps = (_index: number, field: FormFieldConfig): Omit<FormFieldProps, 'field'> => {
        const key = JSON.stringify([field.label, field.type]);
        const answer = answers[key];
        const value = answer !== undefined && isCarriedValueValid(field, answer) ? answer : defaultValue(field);
        const isUpload = field.type === 'photos' || field.type === 'documents';
        return {
            value,
            error: !isUpload && answer !== undefined ? validateFillField(field, value) : '',
            disabled: isUpload,
            onChange: (next) => setAnswers((previous) => ({ ...previous, [key]: next })),
        };
    };

    return { getFormFieldProps };
}
