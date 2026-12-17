import { useCallback, useEffect, useRef, useState } from 'react';
import { io } from 'socket.io-client';
import type { Socket } from 'socket.io-client';
import { api, apiUpload, ApiEndpoint, endpointPath, throwOnFailure } from 'services/apiClient';
import { API_ORIGIN } from 'services/apiOrigin';
import { validateFillField, defaultValue } from 'components/FormEngine';
import { getPrefilledValue, readFormPrefill } from 'features/chainlists/shared/utility/formPrefill';
import type { FormFieldConfig } from 'features/chainlists/shared/series/BlueprintItem.types';
import {
    FORM_PASSWORD_REQUIRED,
    formPasswordHeaders,
    isValidFormPassword,
} from 'features/chainlists/shared/utility/formPassword';
import { INCORRECT_PASSWORD, isPasswordRejection, presentPublicForm, publicFormNamesOf } from './PublicFormPage.model';
import type { PublicFormData, PublicFormNames, PublicFormResult, StateMessage } from './PublicFormPage.model';
import { carriedFieldIndexes, hasFormSchemaChanged, isCarriedValueValid } from 'components/FormEngine/formSchema';
import type { ChainlistFile } from 'utils/attachmentUrl';

type FieldValue = string | string[];
type FieldData = string | (string | ChainlistFile)[];
type LoadState = 'ready' | 'message' | 'password';

const defaultFieldValue = (field: FormFieldConfig): FieldValue => (field.type === 'serial' ? '' : defaultValue(field));

export function usePublicFormPageViewModel(projectId: string, blueprintId: string) {
    const showPath = endpointPath(ApiEndpoint.chainlist.publicFormShow, { projectId, blueprintId });
    const [state, setState] = useState<LoadState>('message');
    const [form, setForm] = useState<PublicFormData | null>(null);
    const [values, setValues] = useState<FieldValue[]>([]);
    const [errors, setErrors] = useState<string[]>([]);
    const [uploadErrors, setUploadErrors] = useState<string[]>([]);
    const [previewUrls, setPreviewUrls] = useState<Record<string, string>>({});
    const [submitting, setSubmitting] = useState(false);
    const [passwordInput, setPasswordInput] = useState('');
    const [passwordError, setPasswordError] = useState('');
    const [showPassword, setShowPassword] = useState(false);
    const [unlocking, setUnlocking] = useState(false);
    const [lockedNames, setLockedNames] = useState<PublicFormNames | null>(null);
    const [message, setMessage] = useState<StateMessage | null>({
        variant: 'loading',
        title: 'Loading',
        subtitle: 'Please wait while we load this form.',
    });
    const [prefill] = useState(() => readFormPrefill(window.location.search));
    const formRef = useRef<PublicFormData | null>(null);
    const liveResultRef = useRef<PublicFormResult | null>(null);
    const hasLoadedRef = useRef(false);
    const hasSubmittedRef = useRef(false);
    const pendingFilesRef = useRef<Record<string, Map<string, File>>>({});
    const uploadedFilesRef = useRef(new Map<string, ChainlistFile>());
    const passwordRef = useRef<string | null>(null);
    const socketRef = useRef<Socket | null>(null);

    const revokePendingFor = useCallback((label: string) => {
        pendingFilesRef.current[label]?.forEach((_file, url) => {
            URL.revokeObjectURL(url);
            uploadedFilesRef.current.delete(url);
        });
        delete pendingFilesRef.current[label];
    }, []);

    const applyForm = useCallback(
        (next: PublicFormData) => {
            const previousForm = formRef.current?.form ?? [];
            const nextForm = next.form;
            formRef.current = next;

            if (hasFormSchemaChanged(previousForm, nextForm)) {
                const carried = carriedFieldIndexes(previousForm, nextForm);
                const keptLabels = new Set(nextForm.filter((_, i) => carried[i] !== -1).map((field) => field.label));
                Object.keys(pendingFilesRef.current).forEach((label) => {
                    if (!keptLabels.has(label)) revokePendingFor(label);
                });
                setValues((previous) =>
                    nextForm.map((field, i) => {
                        const value = carried[i] === -1 ? undefined : previous[carried[i]!];
                        return value !== undefined && isCarriedValueValid(field, value)
                            ? value
                            : ((carried[i] === -1 ? getPrefilledValue(field, prefill) : undefined) ??
                                  defaultFieldValue(field));
                    }),
                );
                setErrors((previous) =>
                    nextForm.map((_, i) => (carried[i] === -1 ? '' : (previous[carried[i]!] ?? ''))),
                );
                setUploadErrors((previous) =>
                    nextForm.map((_, i) => (carried[i] === -1 ? '' : (previous[carried[i]!] ?? ''))),
                );
            }
            setForm(next);
        },
        [prefill, revokePendingFor],
    );

    const present = useCallback(
        (result: PublicFormResult) => {
            const presentation = presentPublicForm(result);
            if (result.kind === 'form' && presentation.state === 'ready') applyForm(result.form);
            if (result.kind === 'locked') {
                if (result.names) setLockedNames(result.names);
                setPasswordError(passwordRef.current ? INCORRECT_PASSWORD : '');
                passwordRef.current = null;
            }
            if (presentation.message) setMessage(presentation.message);
            setState(presentation.state);
        },
        [applyForm],
    );

    useEffect(() => {
        let cancelled = false;
        Promise.all([
            api.get<PublicFormData>(showPath, false),
            new Promise((resolve) => setTimeout(resolve, 1000)),
        ]).then(([res]) => {
            if (cancelled) return;
            hasLoadedRef.current = true;
            const fetched: PublicFormResult =
                res.success && res.data
                    ? { kind: 'form', form: res.data }
                    : isPasswordRejection(res)
                      ? { kind: 'locked', names: publicFormNamesOf(res.error) }
                      : { kind: 'gone' };
            present(liveResultRef.current ?? fetched);
        });
        return () => {
            cancelled = true;
        };
    }, [showPath, present]);

    useEffect(() => {
        const publicSocket = io(`${API_ORIGIN}/public-forms`, {
            path: '/api/v1/ws',
            withCredentials: false,
            autoConnect: false,
            tryAllTransports: true,
        });
        socketRef.current = publicSocket;
        const receive = (result: PublicFormResult) => {
            liveResultRef.current = result;
            if (!hasLoadedRef.current || hasSubmittedRef.current) return;
            present(result);
        };
        publicSocket.on('connect', () =>
            publicSocket.emit('join', { projectId, blueprintId, password: passwordRef.current }),
        );
        publicSocket.on('forms:change', receive);
        publicSocket.connect();
        return () => {
            socketRef.current = null;
            publicSocket.disconnect();
        };
    }, [projectId, blueprintId, present]);

    useEffect(() => () => Object.keys(pendingFilesRef.current).forEach(revokePendingFor), [revokePendingFor]);

    const fields = form?.form ?? [];
    const promptNames: PublicFormNames | null =
        lockedNames ?? (form ? { project_name: form.project_name, blueprint_name: form.blueprint_name } : null);

    const serialFieldIndex = fields.findIndex((field) => field.type === 'serial');
    const serialOverride = values[serialFieldIndex];
    const serialNumberLabel =
        (typeof serialOverride === 'string' && serialOverride) || String(form?.next_serial_number ?? '');

    const handleChange = (index: number, value: FieldValue) => {
        setValues((prev) => prev.map((v, i) => (i === index ? value : v)));
        setErrors((prev) => prev.map((e, i) => (i === index ? validateFillField(fields[index], value) : e)));
    };

    const handleFilesAdd = (index: number, files: File[]) => {
        const field = fields[index];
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
        const field = fields[index];
        const current = values[index];
        const nextUrls = Array.isArray(current) ? current.filter((u) => u !== url) : [];
        setValues((prev) => prev.map((v, i) => (i === index ? nextUrls : v)));
        setErrors((prev) => prev.map((e, i) => (i === index ? validateFillField(fields[index], nextUrls) : e)));

        const map = pendingFilesRef.current[field.label];
        if (map?.has(url)) {
            URL.revokeObjectURL(url);
            map.delete(url);
            uploadedFilesRef.current.delete(url);
        }
        setPreviewUrls((prev) => {
            if (!(url in prev)) return prev;
            const next = { ...prev };
            delete next[url];
            return next;
        });
    };

    const handlePasswordInput = (value: string) => {
        setPasswordInput(value);
        setPasswordError('');
    };

    const handleUnlock = async () => {
        if (unlocking) return;
        const attempt = passwordInput;
        if (!attempt) {
            setPasswordError(FORM_PASSWORD_REQUIRED);
            return;
        }
        if (!isValidFormPassword(attempt)) {
            setPasswordError(INCORRECT_PASSWORD);
            return;
        }

        setUnlocking(true);
        const res = await api.get<PublicFormData>(showPath, false, formPasswordHeaders(attempt));
        setUnlocking(false);
        if (res.success && res.data) {
            passwordRef.current = attempt;
            setPasswordInput('');
            setShowPassword(false);
            socketRef.current?.emit('join', { projectId, blueprintId, password: attempt });
            present({ kind: 'form', form: res.data });
            return;
        }
        if (isPasswordRejection(res)) {
            setPasswordError(INCORRECT_PASSWORD);
            return;
        }
        if (res.httpStatus === 404) {
            present({ kind: 'gone' });
            return;
        }
        setMessage({ variant: 'error', title: 'Error', subtitle: res.message || 'Failed to open the form.' });
        setState('message');
    };

    const handleSubmit = async () => {
        if (submitting) return;
        const newErrors = fields.map((field, i) => validateFillField(field, values[i]));
        if (newErrors.some((e) => e !== '')) {
            setErrors(newErrors);
            return;
        }

        setSubmitting(true);
        const uploadResults = await Promise.all(
            fields.map(async (field, index): Promise<{ value: FieldData; error: string; locked?: true }> => {
                const current = values[index];
                if (!Array.isArray(current)) return { value: current, error: '' };
                const map = pendingFilesRef.current[field.label];
                if (!map || map.size === 0) return { value: current, error: '' };
                const uploaded = uploadedFilesRef.current;
                const resolve = () => current.map((u) => uploaded.get(u) ?? u);

                const isDocument = field.type === 'documents';
                const type = isDocument ? 'document' : 'photo';
                const pendingUrls = current.filter((u) => map.has(u) && !uploaded.has(u));
                if (pendingUrls.length === 0) return { value: resolve(), error: '' };
                const files = pendingUrls.map((u) => map.get(u)!);
                try {
                    const formData = new FormData();
                    files.forEach((file) => formData.append('files', file));
                    const res = await apiUpload<{ files: ChainlistFile[] }>(
                        ApiEndpoint.chainlist.publicFormUpload,
                        formData,
                        { projectId, blueprintId, type },
                        false,
                        formPasswordHeaders(passwordRef.current),
                    );
                    if (isPasswordRejection(res)) return { value: current, error: '', locked: true };
                    if (!res.success || !res.data) {
                        throwOnFailure(res, `Failed to upload ${isDocument ? 'documents' : 'photos'}`);
                    }
                    if (res.data.files.length !== pendingUrls.length) throw new Error('Files could not be uploaded.');
                    pendingUrls.forEach((u, i) => uploaded.set(u, res.data!.files[i]!));
                    return { value: resolve(), error: '' };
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

        if (uploadResults.some((r) => 'locked' in r)) {
            setSubmitting(false);
            present({ kind: 'locked', names: null });
            return;
        }
        if (uploadResults.some((r) => r.error)) {
            setSubmitting(false);
            setUploadErrors(uploadResults.map((r) => r.error));
            return;
        }

        const resolvedValues = uploadResults.map((r) => r.value);

        const items = fields.map((field, i) => ({ label: field.label, data: resolvedValues[i] }));
        const res = await api.post<{ row: { serial_number: number } }>(
            endpointPath(ApiEndpoint.chainlist.publicFormCreate, { projectId, blueprintId }),
            items,
            false,
            formPasswordHeaders(passwordRef.current),
        );
        setSubmitting(false);
        if (isPasswordRejection(res)) {
            present({ kind: 'locked', names: null });
            return;
        }
        if (!res.success || !res.data) {
            setMessage({ variant: 'error', title: 'Error', subtitle: res.message || 'Failed to submit form.' });
            setState('message');
            return;
        }
        hasSubmittedRef.current = true;
        fields.forEach((field) => revokePendingFor(field.label));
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
        fields,
        serialNumberLabel,
        values,
        errors,
        uploading: fields.map(() => submitting),
        uploadErrors,
        previewUrls,
        submitting,
        message,
        promptNames,
        passwordInput,
        passwordError,
        showPassword,
        setShowPassword,
        unlocking,
        handlePasswordInput,
        handleUnlock,
        handleChange,
        handleFilesAdd,
        handleFileRemove,
        handleSubmit,
    };
}
