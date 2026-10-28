import { useEffect, useRef, useState } from 'react';
import { useToastContext } from 'providers/ToastProvider';
import { useOptionalAuthContext } from 'providers/AuthProvider';
import { ChainlistService } from 'features/chainlists/shared/service/ChainlistService';
import { validateFillField, defaultValue } from 'components/FormEngine';
import type { FieldValue } from 'components/FormEngine';
import type { FormFieldSchema } from 'features/chainlists/shared/series/BlueprintItem.types';
import type { FillFormDialogProps } from './FillFormDialog.types';

export function useFillFormDialogViewModel({
    isOpen,
    projectId,
    blueprintId,
    schema,
    initialData,
    onSave,
}: Pick<FillFormDialogProps, 'isOpen' | 'projectId' | 'blueprintId' | 'schema' | 'initialData' | 'onSave'>) {
    const { enqueue } = useToastContext();
    const ownerId = useOptionalAuthContext()?.user?.id ?? null;
    const [values, setValues] = useState<FieldValue[]>([]);
    const [errors, setErrors] = useState<string[]>([]);
    const [saving, setSaving] = useState(false);
    const prevSchemaRef = useRef<FormFieldSchema[] | null>(null);
    const pendingFilesRef = useRef<Record<string, Map<string, File>>>({});

    const revokePendingFor = (label: string) => {
        pendingFilesRef.current[label]?.forEach((_file, url) => URL.revokeObjectURL(url));
        delete pendingFilesRef.current[label];
    };

    useEffect(() => {
        if (!isOpen) {
            prevSchemaRef.current = null;
            Object.keys(pendingFilesRef.current).forEach(revokePendingFor);
            return;
        }
        const prevSchema = prevSchemaRef.current;
        prevSchemaRef.current = schema;
        if (prevSchema === schema) return;

        if (prevSchema === null) {
            setValues(
                schema.map((field) => {
                    const restored = initialData?.find((d) => d.label === field.label);
                    return restored ? restored.data : defaultValue(field);
                }),
            );
            setErrors(schema.map(() => ''));
            return;
        }

        const nextLabels = new Set(schema.map((f) => f.label));
        Object.keys(pendingFilesRef.current).forEach((label) => {
            if (!nextLabels.has(label)) revokePendingFor(label);
        });

        setValues((prev) =>
            schema.map((field) => {
                const oldIndex = prevSchema.findIndex((f) => f.label === field.label);
                return oldIndex !== -1 ? prev[oldIndex] : defaultValue(field);
            }),
        );
        setErrors((prev) =>
            schema.map((field) => {
                const oldIndex = prevSchema.findIndex((f) => f.label === field.label);
                return oldIndex !== -1 ? prev[oldIndex] : '';
            }),
        );
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [isOpen, schema]);

    const handleChange = (index: number, value: string) => {
        setValues((prev) => prev.map((v, i) => (i === index ? value : v)));
        const message = validateFillField(schema[index], value);
        setErrors((prev) => prev.map((e, i) => (i === index ? message : e)));
    };

    const handleFilesAdd = (index: number, files: File[]) => {
        const field = schema[index];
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
        const field = schema[index];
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
        if (saving) return;
        const newErrors = schema.map((field, i) => validateFillField(field, values[i]));
        if (newErrors.some((e) => e !== '')) {
            setErrors(newErrors);
            return;
        }

        setSaving(true);
        try {
            const resolvedValues = await Promise.all(
                schema.map(async (field, index) => {
                    const current = values[index];
                    if (!Array.isArray(current)) return current;
                    const map = pendingFilesRef.current[field.label];
                    if (!map || map.size === 0) return current;

                    const isDocument = field.type === 'documents';
                    const type = isDocument ? 'document' : 'photo';
                    const pendingUrls = current.filter((u) => map.has(u));
                    const files = pendingUrls.map((u) => map.get(u)!);
                    const uploadedUrls = await ChainlistService.uploadFormFiles(
                        projectId,
                        blueprintId,
                        files,
                        type,
                        ownerId,
                    );
                    let cursor = 0;
                    return current.map((u) => (map.has(u) ? uploadedUrls[cursor++]! : u));
                }),
            );
            schema.forEach((field) => revokePendingFor(field.label));
            setValues(resolvedValues);
            onSave(schema.map((field, i) => ({ label: field.label, data: resolvedValues[i] })));
        } catch (error) {
            enqueue({
                message: error instanceof Error ? error.message : 'Failed to upload files',
                immediate: true,
            });
        } finally {
            setSaving(false);
        }
    };

    return {
        values,
        errors,
        uploading: schema.map(() => saving),
        saving,
        handleChange,
        handleFilesAdd,
        handleFileRemove,
        handleSave,
    };
}
