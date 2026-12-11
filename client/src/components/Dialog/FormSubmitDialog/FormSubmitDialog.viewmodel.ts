import { useEffect, useRef, useState } from 'react';
import { useToastContext } from 'providers/ToastProvider';
import { validateFillField, defaultValue } from 'components/FormEngine';
import type { FieldValue } from 'components/FormEngine';
import type { FormFieldConfig } from 'features/chainlists/shared/series/BlueprintItem.types';
import type { FormSubmitFieldsProps } from './FormSubmitDialog.types';
import { failureMessage } from 'services/apiClient';
import { getPrefilledValue } from 'features/chainlists/shared/utility/formPrefill';
import { carriedFieldIndexes, isCarriedValueValid } from 'features/chainlists/public/PublicFormPage.model';

export function useFormSubmitDialogViewModel({
    uploadFiles,
    form,
    initialData,
    prefill,
    onSave,
}: Pick<FormSubmitFieldsProps, 'uploadFiles' | 'form' | 'initialData' | 'prefill' | 'onSave'>) {
    const { enqueue } = useToastContext();
    const [values, setValues] = useState<FieldValue[]>([]);
    const [errors, setErrors] = useState<string[]>([]);
    const [saving, setSaving] = useState(false);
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
                    const restored = initialData?.find((d) => d.label === field.label);
                    return restored?.data ?? getPrefilledValue(field, prefill) ?? defaultValue(field);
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

    const handleSave = async () => {
        if (savingRef.current || form.length === 0) return;
        const newErrors = form.map((field, i) => validateFillField(field, values[i]));
        if (newErrors.some((e) => e !== '')) {
            setErrors(newErrors);
            return;
        }

        savingRef.current = true;
        setSaving(true);
        let errorMessage = 'Failed to upload files';
        try {
            const resolvedValues = await Promise.all(
                form.map(async (field, index) => {
                    const current = values[index];
                    if (!Array.isArray(current)) return current;
                    const map = pendingFilesRef.current[field.label];
                    if (!map || map.size === 0) return current;

                    const isDocument = field.type === 'documents';
                    const type = isDocument ? 'document' : 'photo';
                    const pendingUrls = current.filter((u) => map.has(u));
                    const files = pendingUrls.map((u) => map.get(u)!);
                    const uploadedUrls = await uploadFiles(files, type);
                    let cursor = 0;
                    return current.map((u) => (map.has(u) ? uploadedUrls[cursor++]! : u));
                }),
            );
            form.forEach((field) => revokePendingFor(field.label));
            setValues(resolvedValues);
            errorMessage = 'Failed to submit form';
            await onSave(form.map((field, i) => ({ label: field.label, data: resolvedValues[i] })));
        } catch (error) {
            enqueue({
                message: failureMessage(error, errorMessage),
                immediate: true,
            });
        } finally {
            savingRef.current = false;
            setSaving(false);
        }
    };

    return {
        values,
        errors,
        uploading: form.map(() => saving),
        saving,
        handleChange,
        handleFilesAdd,
        handleFileRemove,
        handleSave,
    };
}
