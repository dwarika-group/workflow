import { useDialogItemOpen } from '../itemBinding';
import { useCallback, useEffect, useRef, useState } from 'react';
import { Box, CircularProgress, TextField, Typography } from '@mui/material';
import { ContentDialog, FieldValidity } from 'components';
import FormSubmitFields from './FormSubmitFields';
import { queueFormSubmission, uploadStagedFormFiles } from './FormSubmitDialog.model';
import type { FormSubmitDialogProps } from './FormSubmitDialog.types';
import { ChainlistService } from 'features/chainlists/shared/service/ChainlistService';
import { ChainlistTimelineService } from 'features/chainlists/shared/service/ChainlistTimelineService';
import {
    beginChainlistAction,
    pipelinePreviewStore,
    useFormPipelinePreview,
} from 'features/chainlists/shared/utility/pendingPipelineChanges';
import { useToastContext } from 'providers/ToastProvider';
import { useAuthContext } from 'providers/AuthProvider';
import { FORM_PASSWORD_MAX_CHARS, isValidFormPassword } from 'features/chainlists/shared/utility/formPassword';
import { socket } from 'services/socketClient';
import { useSocketEvents } from 'hooks/useSocketEvents';
import { newCuid } from 'utils/cuid';
import {
    INCORRECT_PASSWORD,
    MAX_ENTRIES_MESSAGE,
    NOT_ACCEPTING_MESSAGE,
    NOT_FOUND_MESSAGE,
} from 'features/chainlists/public/PublicFormPage.model';
import type { FormFieldConfig } from 'features/chainlists/shared/series/BlueprintItem.types';

const MIN_FORM_LOADING_MS = 1000;

type FormSubmitState =
    | { kind: 'loading' }
    | { kind: 'error' | 'password'; message: string }
    | { kind: 'ready'; form: FormFieldConfig[]; password: string | null };

export default function FormSubmitDialog(props: FormSubmitDialogProps) {
    const open = useDialogItemOpen(props.isOpen, props.onCancel, true, props.itemBinding);
    return open ? <FormSubmitSession key={`${props.projectId}:${props.blueprintId}`} {...props} /> : null;
}

function FormSubmitSession({
    projectId,
    blueprintId,
    initialData,
    initialFiles,
    prefill,
    title = 'Form submit',
    preparePreview,
    queueOnOffline = false,
    onRestore,
    onCancel,
}: FormSubmitDialogProps) {
    const { user } = useAuthContext();
    const preview = useFormPipelinePreview(user?.id, projectId, blueprintId);
    const { enqueue } = useToastContext();
    const [state, setState] = useState<FormSubmitState>({ kind: 'loading' });
    const [password, setPassword] = useState('');
    const [unlocking, setUnlocking] = useState(false);
    const minimumLoadingUntil = useRef(0);
    const request = useRef({ latestId: 0 });
    const attemptedPassword = useRef<string | null>(null);

    const load = useCallback(
        async (passive = false) => {
            const id = ++request.current.latestId;
            const attempt = attemptedPassword.current;
            const res = await ChainlistService.getForm(projectId, blueprintId, attempt, passive);
            if (id !== request.current.latestId) return;
            const remaining = minimumLoadingUntil.current - performance.now();
            if (remaining > 0) await new Promise((resolve) => window.setTimeout(resolve, remaining));
            if (id !== request.current.latestId) return;
            setUnlocking(false);
            if (res.success && res.data) {
                setState({ kind: 'ready', form: res.data.form, password: attempt });
            } else if (
                res.httpStatus === 403 &&
                typeof (res.error as { form_password?: unknown } | undefined)?.form_password === 'string'
            ) {
                attemptedPassword.current = null;
                setState((previous) => ({
                    kind: 'password',
                    message: attempt ? INCORRECT_PASSWORD : previous.kind === 'password' ? previous.message : '',
                }));
            } else {
                const message =
                    res.httpStatus === 404
                        ? NOT_FOUND_MESSAGE.subtitle
                        : res.httpStatus === 403
                          ? NOT_ACCEPTING_MESSAGE.subtitle
                          : res.httpStatus === 409
                            ? res.message || MAX_ENTRIES_MESSAGE.subtitle
                            : res.message;
                setState({ kind: 'error', message: message || 'Failed to open the form.' });
            }
        },
        [projectId, blueprintId],
    );

    useSocketEvents(
        {
            'forms:change': (change) => {
                if (
                    change.kind === 'schema'
                        ? change.blueprint.id === blueprintId
                        : change.projectId === projectId && change.blueprintId === blueprintId
                ) {
                    void load(true);
                }
            },
        },
        [load],
    );

    useEffect(() => {
        const pending = request.current;
        minimumLoadingUntil.current = performance.now() + MIN_FORM_LOADING_MS;
        const watch = () => {
            socket.emit('chainlists:form:watch', { projectId, blueprintId });
        };
        const reconnect = () => {
            watch();
            void load(true);
        };
        socket.on('connect', reconnect);
        if (socket.connected) watch();
        const initialRequestId = pending.latestId;
        queueMicrotask(() => {
            if (pending.latestId === initialRequestId) void load();
        });
        return () => {
            pending.latestId++;
            socket.off('connect', reconnect);
            if (socket.connected) socket.emit('chainlists:form:watch', null);
        };
    }, [load, projectId, blueprintId]);

    const previewMessage = preview.removed
        ? NOT_FOUND_MESSAGE.subtitle
        : preview.setting?.setting_internal_form_enabled === false
          ? NOT_ACCEPTING_MESSAGE.subtitle
          : undefined;
    if (state.kind === 'ready' && !previewMessage) {
        return (
            <FormSubmitFields
                title={title}
                form={preview.form ?? state.form}
                readOnly={!!(preview.form || preview.setting || preview.pendingSubmission)}
                initialData={initialData}
                initialFiles={initialFiles}
                prefill={prefill}
                onCancel={onCancel}
                onSave={(items, files) => {
                    const release = beginChainlistAction(user?.id, `${projectId}:${blueprintId}`);
                    if (!release) return;
                    const preview = preparePreview?.(items);
                    const removeSharedPreview = preview
                        ? undefined
                        : pipelinePreviewStore.stage(user?.id, {
                              kind: 'formSubmission',
                              id: `temp_row_${newCuid()}`,
                              projectId,
                              blueprintId,
                              createdAt: new Date().toISOString(),
                              items,
                              form: state.form,
                          });
                    queueFormSubmission(
                        enqueue,
                        items,
                        {
                            commit: async () => {
                                try {
                                    const readyItems = await uploadStagedFormFiles(
                                        state.form,
                                        items,
                                        files,
                                        (staged, type) =>
                                            ChainlistService.uploadFormFiles(
                                                projectId,
                                                blueprintId,
                                                staged,
                                                type,
                                                user?.id,
                                                state.password,
                                            ),
                                    );
                                    if (!readyItems) {
                                        preview?.remove();
                                        removeSharedPreview?.();
                                        return;
                                    }
                                    const result = await ChainlistTimelineService.createRow(
                                        projectId,
                                        blueprintId,
                                        readyItems,
                                        { password: state.password, queueOnOffline },
                                    );
                                    if (result) preview?.confirm(result.row);
                                    else preview?.remove();
                                    removeSharedPreview?.();
                                } finally {
                                    release();
                                }
                            },
                            rollback: () => {
                                preview?.remove();
                                removeSharedPreview?.();
                                release();
                            },
                        },
                        (data) => onRestore(data, files),
                    );
                    onCancel();
                }}
            />
        );
    }

    const passwordRequired = state.kind === 'password' && !previewMessage;
    return (
        <ContentDialog
            title={title}
            isOpen
            onCancel={onCancel}
            onConfirm={
                passwordRequired
                    ? () => {
                          if (!isValidFormPassword(password)) return;
                          attemptedPassword.current = password;
                          setUnlocking(true);
                          void load();
                      }
                    : undefined
            }
            confirmLabel="Open"
            confirmDisabled={unlocking}
        >
            {state.kind === 'password' && passwordRequired ? (
                <>
                    <FieldValidity valid={isValidFormPassword(password)} />
                    <TextField
                        autoFocus
                        fullWidth
                        required
                        type="password"
                        label="Form password"
                        value={password}
                        error={!!state.message}
                        helperText={state.message || undefined}
                        slotProps={{ htmlInput: { maxLength: FORM_PASSWORD_MAX_CHARS } }}
                        onChange={(event) => {
                            setPassword(event.target.value);
                            if (state.message) setState({ kind: 'password', message: '' });
                        }}
                    />
                </>
            ) : (
                <Box sx={{ display: 'grid', placeItems: 'center', minHeight: 96 }}>
                    {state.kind === 'loading' && !previewMessage ? (
                        <CircularProgress size={28} aria-label="Loading form" />
                    ) : (
                        <Typography role="status" color="text.secondary" align="center">
                            {previewMessage ?? ('message' in state ? state.message : '')}
                        </Typography>
                    )}
                </Box>
            )}
        </ContentDialog>
    );
}
