import { useCallback, useEffect, useRef, useState } from 'react';
import { io } from 'socket.io-client';
import { api, apiUpload, ApiEndpoint, throwOnFailure } from 'services/apiClient';
import { API_ORIGIN } from 'services/apiOrigin';
import { validateFillField, defaultValue } from 'components/FormEngine';
import type { FormFieldSchema } from 'features/chainlists/shared/series/BlueprintItem.types';
import { carriedFieldIndexes, isCarriedValueValid, isSchemaReshaped, presentPublicForm } from './PublicFormPage.model';
import type { PublicFormData, PublicFormResult, StateMessage } from './PublicFormPage.model';

type FieldValue = string | string[];
type LoadState = 'ready' | 'message';

const defaultFieldValue = (field: FormFieldSchema): FieldValue => (field.type === 'serial' ? '' : defaultValue(field));

export function usePublicFormPageViewModel(projectId: string, blueprintId: string) {
    const basePath = `/chainlists/project/${projectId}/blueprint/${blueprintId}`;
    const [state, setState] = useState<LoadState>('message');
    const [form, setForm] = useState<PublicFormData | null>(null);
    const [values, setValues] = useState<FieldValue[]>([]);
    const [errors, setErrors] = useState<string[]>([]);
    const [uploadErrors, setUploadErrors] = useState<string[]>([]);
    const [previewUrls, setPreviewUrls] = useState<Record<string, string>>({});
    const [submitting, setSubmitting] = useState(false);
    const [message, setMessage] = useState<StateMessage | null>({
        variant: 'loading',
        title: 'Loading',
        subtitle: 'Please wait while we load this form.',
    });
    const formRef = useRef<PublicFormData | null>(null);
    const liveResultRef = useRef<PublicFormResult | null>(null);
    const hasLoadedRef = useRef(false);
    const hasSubmittedRef = useRef(false);
    const pendingFilesRef = useRef<Record<string, Map<string, File>>>({});

    const revokePendingFor = useCallback((label: string) => {
        pendingFilesRef.current[label]?.forEach((_file, url) => URL.revokeObjectURL(url));
        delete pendingFilesRef.current[label];
    }, []);

    const applyForm = useCallback(
        (next: PublicFormData) => {
            const previousSchema = formRef.current?.form_schema ?? [];
            const nextSchema = next.form_schema;
            const carried = carriedFieldIndexes(previousSchema, nextSchema);
            formRef.current = next;

            if (isSchemaReshaped(previousSchema, carried)) {
                const keptLabels = new Set(nextSchema.filter((_, i) => carried[i] !== -1).map((field) => field.label));
                Object.keys(pendingFilesRef.current).forEach((label) => {
                    if (!keptLabels.has(label)) revokePendingFor(label);
                });
                setValues((previous) =>
                    nextSchema.map((field, i) => {
                        const value = carried[i] === -1 ? undefined : previous[carried[i]!];
                        return value !== undefined && isCarriedValueValid(field, value)
                            ? value
                            : defaultFieldValue(field);
                    }),
                );
                setErrors((previous) =>
                    nextSchema.map((_, i) => (carried[i] === -1 ? '' : (previous[carried[i]!] ?? ''))),
                );
                setUploadErrors((previous) =>
                    nextSchema.map((_, i) => (carried[i] === -1 ? '' : (previous[carried[i]!] ?? ''))),
                );
            }
            setForm(next);
        },
        [revokePendingFor],
    );

    const present = useCallback(
        (result: PublicFormResult) => {
            if (result.kind === 'form') applyForm(result.form);
            const presentation = presentPublicForm(result);
            if (presentation.message) setMessage(presentation.message);
            setState(presentation.state);
        },
        [applyForm],
    );

    useEffect(() => {
        let cancelled = false;
        Promise.all([
            api.get<PublicFormData>(`${basePath}/form/show`, false),
            new Promise((resolve) => setTimeout(resolve, 1000)),
        ]).then(([res]) => {
            if (cancelled) return;
            hasLoadedRef.current = true;
            const fetched: PublicFormResult =
                res.success && res.data ? { kind: 'form', form: res.data } : { kind: 'gone' };
            present(liveResultRef.current ?? fetched);
        });
        return () => {
            cancelled = true;
        };
    }, [basePath, present]);

    useEffect(() => {
        const publicSocket = io(`${API_ORIGIN}/public-forms`, { path: '/api/v1/ws', withCredentials: false });
        const receive = (result: PublicFormResult) => {
            liveResultRef.current = result;
            if (!hasLoadedRef.current || hasSubmittedRef.current) return;
            present(result);
        };
        publicSocket.on('connect', () => publicSocket.emit('join', { projectId, blueprintId }));
        publicSocket.on('chainlists:public-form:update', (payload: PublicFormData) =>
            receive({ kind: 'form', form: payload }),
        );
        publicSocket.on('chainlists:public-form:unavailable', () => receive({ kind: 'gone' }));
        return () => {
            publicSocket.disconnect();
        };
    }, [projectId, blueprintId, present]);

    useEffect(() => () => Object.keys(pendingFilesRef.current).forEach(revokePendingFor), [revokePendingFor]);

    const schema = form?.form_schema ?? [];

    const serialFieldIndex = schema.findIndex((field) => field.type === 'serial');
    const serialNumberLabel =
        serialFieldIndex !== -1
            ? typeof values[serialFieldIndex] === 'string'
                ? (values[serialFieldIndex] as string)
                : ''
            : String(form?.next_serial_number ?? '');

    const handleChange = (index: number, value: string) => {
        setValues((prev) => prev.map((v, i) => (i === index ? value : v)));
        setErrors((prev) => prev.map((e, i) => (i === index ? validateFillField(schema[index], value) : e)));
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

        setPreviewUrls((prev) => {
            const next = { ...prev };
            blobUrls.forEach((u) => {
                next[u] = u;
            });
            return next;
        });
        setUploadErrors((prev) => prev.map((e, i) => (i === index ? '' : e)));

        const nextUrls = [...currentUrls, ...blobUrls];
        setValues((prev) => prev.map((v, i) => (i === index ? nextUrls : v)));
        setErrors((prev) => prev.map((e, i) => (i === index ? validateFillField(field, nextUrls) : e)));
    };

    const handleFileRemove = (index: number, url: string) => {
        const field = schema[index];
        const current = values[index];
        const nextUrls = Array.isArray(current) ? current.filter((u) => u !== url) : [];
        setValues((prev) => prev.map((v, i) => (i === index ? nextUrls : v)));
        setErrors((prev) => prev.map((e, i) => (i === index ? validateFillField(schema[index], nextUrls) : e)));

        const map = pendingFilesRef.current[field.label];
        if (map?.has(url)) {
            URL.revokeObjectURL(url);
            map.delete(url);
        }
        setPreviewUrls((prev) => {
            if (!(url in prev)) return prev;
            const next = { ...prev };
            delete next[url];
            return next;
        });
    };

    const handleSubmit = async () => {
        if (submitting) return;
        const newErrors = schema.map((field, i) => validateFillField(field, values[i]));
        if (newErrors.some((e) => e !== '')) {
            setErrors(newErrors);
            return;
        }

        setSubmitting(true);
        const uploadResults = await Promise.all(
            schema.map(async (field, index) => {
                const current = values[index];
                if (!Array.isArray(current)) return { value: current, error: '' };
                const map = pendingFilesRef.current[field.label];
                if (!map || map.size === 0) return { value: current, error: '' };

                const isDocument = field.type === 'documents';
                const type = isDocument ? 'document' : 'photo';
                const pendingUrls = current.filter((u) => map.has(u));
                const files = pendingUrls.map((u) => map.get(u)!);
                try {
                    const formData = new FormData();
                    files.forEach((file) => formData.append('files', file));
                    const res = await apiUpload<{ urls: string[] }>(
                        ApiEndpoint.chainlist.publicFormUpload,
                        formData,
                        { projectId, blueprintId, type },
                        false,
                    );
                    if (!res.success || !res.data) {
                        throwOnFailure(res, `Failed to upload ${isDocument ? 'documents' : 'photos'}`);
                    }
                    let cursor = 0;
                    const nextValue = current.map((u) => (map.has(u) ? res.data!.urls[cursor++]! : u));
                    return { value: nextValue, error: '' };
                } catch (error) {
                    return {
                        value: current,
                        error:
                            error instanceof Error
                                ? error.message
                                : `Failed to upload ${isDocument ? 'documents' : 'photos'}`,
                    };
                }
            }),
        );

        if (uploadResults.some((r) => r.error)) {
            setSubmitting(false);
            setUploadErrors(uploadResults.map((r) => r.error));
            return;
        }

        const resolvedValues = uploadResults.map((r) => r.value);
        schema.forEach((field) => revokePendingFor(field.label));
        setValues(resolvedValues);

        const items = schema.map((field, i) => ({ label: field.label, data: resolvedValues[i] }));
        const res = await api.post<{ row: { serial_number: number } }>(`${basePath}/form/create`, items, false);
        setSubmitting(false);
        if (!res.success || !res.data) {
            setMessage({ variant: 'error', title: 'Error', subtitle: res.message || 'Failed to submit form.' });
            setState('message');
            return;
        }
        hasSubmittedRef.current = true;
        setMessage({
            variant: 'success',
            title: 'Submitted',
            subtitle: `Thank you, your request #${res.data.row.serial_number} has been recorded.`,
        });
        setState('message');
    };

    return {
        state,
        form,
        schema,
        serialNumberLabel,
        values,
        errors,
        uploading: schema.map(() => submitting),
        uploadErrors,
        previewUrls,
        submitting,
        message,
        handleChange,
        handleFilesAdd,
        handleFileRemove,
        handleSubmit,
    };
}
