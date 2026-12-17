import { useEffect, useRef, useState } from 'react';
import { validateFillField, defaultValue } from 'components/FormEngine';
import type { FieldValue } from 'components/FormEngine';
import type { FormFieldConfig } from 'features/chainlists/shared/series/BlueprintItem.types';
import type { FormSubmitFieldsProps } from './FormSubmitDialog.types';
import { getPrefilledValue } from 'features/chainlists/shared/utility/formPrefill';
import { carriedFieldIndexes, isCarriedValueValid } from 'components/FormEngine/formSchema';
import type { RowFormValue } from 'features/chainlists/shared/series/Task.types';

const stagedValue = (data: RowFormValue): string | string[] =>
    Array.isArray(data) ? data.filter((value): value is string => typeof value === 'string') : data;

export function useFormSubmitDialogViewModel({
    form,
    initialData,
    initialFiles,
    prefill,
    onSave,
}: Pick<FormSubmitFieldsProps, 'form' | 'initialData' | 'initialFiles' | 'prefill' | 'onSave'>) {
    const [values, setValues] = useState<FieldValue[]>([]);
    const [errors, setErrors] = useState<string[]>([]);
    const savingRef = useRef(false);
    const prevFormRef = useRef<FormFieldConfig[] | null>(null);
    const pendingFilesRef = useRef<Record<string, Map<string, File>>>({});

    const revokePendingFor = (label: string) => {
        pendingFilesRef.current[label]?.forEach((_file, url) => URL.revokeObjectURL(url));
        delete pendingFilesRef.current[label];
    };

    useEffect(() => {
        const prevForm = prevFormRef.current;
        prevFormRef.current = form;
        if (prevForm === form) return;

        if (prevForm === null) {
            setValues(
                form.map((field) => {
                    const found = initialData?.find((d) => d.label === field.label);
                    const restored = found && { ...found, data: stagedValue(found.data) };
                    if (!Array.isArray(restored?.data) || !initialFiles?.size)
                        return restored?.data ?? getPrefilledValue(field, prefill) ?? defaultValue(field);
                    const pending = (pendingFilesRef.current[field.label] ??= new Map());
                    return restored.data.map((url) => {
                        const file = initialFiles.get(url);
                        if (!file) return url;
                        const freshUrl = URL.createObjectURL(file);
                        pending.set(freshUrl, file);
                        return freshUrl;
                    });
                }),
            );
            setErrors(form.map(() => ''));
            return;
        }

        const carried = carriedFieldIndexes(prevForm, form);
        const nextLabels = new Set(form.filter((_, index) => carried[index] !== -1).map((field) => field.label));
        Object.keys(pendingFilesRef.current).forEach((label) => {
            if (!nextLabels.has(label)) revokePendingFor(label);
        });

        setValues((previous) =>
            form.map((field, index) => {
                const oldIndex = carried[index]!;
                const value = oldIndex === -1 ? undefined : previous[oldIndex];
                return value !== undefined && isCarriedValueValid(field, value)
                    ? value
                    : ((oldIndex === -1 ? getPrefilledValue(field, prefill) : undefined) ?? defaultValue(field));
            }),
        );
        setErrors((previous) => carried.map((oldIndex) => previous[oldIndex] ?? ''));
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [form]);

    useEffect(
        () => () => {
            Object.keys(pendingFilesRef.current).forEach(revokePendingFor);
            prevFormRef.current = null;
        },
        [],
    );

    const handleChange = (index: number, value: FieldValue) => {
        setValues((prev) => prev.map((v, i) => (i === index ? value : v)));
        const message = validateFillField(form[index], value);
        setErrors((prev) => prev.map((e, i) => (i === index ? message : e)));
    };

    const handleFilesAdd = (index: number, files: File[]) => {
        const field = form[index];
        const current = values[index];
        const currentUrls = Array.isArray(current) ? current : [];
        const remaining = field.max !== undefined ? field.max - currentUrls.length : files.length;
        if (remaining <= 0) return;
        const toStage = files.slice(0, remaining);

        const map = (pendingFilesRef.current[field.label] ??= new Map());
        const blobUrls = toStage.map((file) => {
            const blobUrl = URL.createObjectURL(file);
            map.set(blobUrl, file);
            return blobUrl;
        });

        const nextUrls = [...currentUrls, ...blobUrls];
        setValues((prev) => prev.map((v, i) => (i === index ? nextUrls : v)));
        const message = validateFillField(field, nextUrls);
        setErrors((prev) => prev.map((e, i) => (i === index ? message : e)));
    };

    const handleFileRemove = (index: number, url: string) => {
        const field = form[index];
        const current = values[index];
        const nextUrls = Array.isArray(current) ? current.filter((u) => u !== url) : [];
        const map = pendingFilesRef.current[field.label];
        if (map?.has(url)) {
            URL.revokeObjectURL(url);
            map.delete(url);
        }
        setValues((prev) => prev.map((v, i) => (i === index ? nextUrls : v)));
        const message = validateFillField(field, nextUrls);
        setErrors((prev) => prev.map((e, i) => (i === index ? message : e)));
    };

    const handleSave = () => {
        if (savingRef.current || form.length === 0) return;
        const newErrors = form.map((field, i) => validateFillField(field, values[i]));
        if (newErrors.some((e) => e !== '')) {
            setErrors(newErrors);
            return;
        }

        savingRef.current = true;
        const items = form.map((field, i) => ({ label: field.label, data: values[i] }));
        const files = new Map(Object.values(pendingFilesRef.current).flatMap((entries) => [...entries]));
        try {
            onSave(items, files);
        } finally {
            savingRef.current = false;
        }
    };

    return {
        values,
        errors,
        handleChange,
        handleFilesAdd,
        handleFileRemove,
        handleSave,
    };
}
