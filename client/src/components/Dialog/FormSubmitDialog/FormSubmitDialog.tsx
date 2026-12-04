import { useCallback, useEffect, useRef, useState } from 'react';
import { Box, CircularProgress, TextField, Typography } from '@mui/material';
import { ContentDialog, FieldValidity } from 'components';
import FormSubmitFields from './FormSubmitFields';
import type { FormSubmitDialogProps } from './FormSubmitDialog.types';
import { ChainlistService } from 'features/chainlists/shared/service/ChainlistService';
import { ChainlistTimelineService } from 'features/chainlists/shared/service/ChainlistTimelineService';
import { useToastContext } from 'providers/ToastProvider';
import { useAuthContext } from 'providers/AuthProvider';
import { FORM_PASSWORD_MAX_CHARS, isValidFormPassword } from 'features/chainlists/shared/utility/formPassword';
import type { FormFieldConfig } from 'features/chainlists/shared/series/BlueprintItem.types';

type FormSubmitState =
    | { kind: 'loading' }
    | { kind: 'error' | 'password'; message: string }
    | { kind: 'ready'; form: FormFieldConfig[]; password: string | null };

export default function FormSubmitDialog({ isOpen, ...props }: FormSubmitDialogProps) {
    return isOpen ? <FormSubmitSession key={`${props.projectId}:${props.blueprintId}`} {...props} /> : null;
}

function FormSubmitSession({
    projectId,
    blueprintId,
    initialData,
    title = 'Form submit',
    onSave,
    onCancel,
}: Omit<FormSubmitDialogProps, 'isOpen'>) {
    const { user } = useAuthContext();
    const { enqueue } = useToastContext();
    const [state, setState] = useState<FormSubmitState>({ kind: 'loading' });
    const [password, setPassword] = useState('');
    const [unlocking, setUnlocking] = useState(false);
    const request = useRef(0);

    const load = useCallback(
        async (attempt: string | null) => {
            const id = ++request.current;
            const res = await ChainlistService.getForm(projectId, blueprintId, attempt);
            if (id !== request.current) return;
            setUnlocking(false);
            if (res.success && res.data) {
                setState({ kind: 'ready', form: res.data.form, password: attempt });
            } else if (
                res.httpStatus === 403 &&
                typeof (res.error as { form_password?: unknown } | undefined)?.form_password === 'string'
            ) {
                setState({ kind: 'password', message: attempt ? (res.message ?? 'Password is incorrect.') : '' });
            } else {
                setState({ kind: 'error', message: res.message || 'Could not load the form.' });
            }
        },
        [projectId, blueprintId],
    );

    useEffect(() => {
        void load(null);
        return () => {
            request.current++;
        };
    }, [load]);

    if (state.kind === 'ready') {
        return (
            <FormSubmitFields
                title={title}
                form={state.form}
                initialData={initialData}
                uploadFiles={(files, type) =>
                    ChainlistService.uploadFormFiles(projectId, blueprintId, files, type, user?.id, state.password)
                }
                onCancel={onCancel}
                onSave={async (items) => {
                    if (onSave) return onSave(items, state.password);
                    await ChainlistTimelineService.createRow(projectId, blueprintId, items, {
                        password: state.password,
                        queueOnOffline: false,
                    });
                    onCancel();
                    enqueue({ message: 'Form submitted.', immediate: true });
                }}
            />
        );
    }

    const passwordRequired = state.kind === 'password';
    return (
        <ContentDialog
            title={title}
            isOpen
            onCancel={onCancel}
            onConfirm={
                passwordRequired
                    ? () => {
                          setUnlocking(true);
                          void load(password);
                      }
                    : undefined
            }
            confirmLabel="Open"
            confirmDisabled={unlocking}
        >
            {state.kind === 'loading' ? (
                <Box sx={{ display: 'grid', placeItems: 'center', minHeight: 96 }}>
                    <CircularProgress size={28} aria-label="Loading form" />
                </Box>
            ) : state.kind === 'password' ? (
                <>
                    <FieldValidity valid={isValidFormPassword(password, 1)} />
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
                <Typography color="text.secondary">{state.message}</Typography>
            )}
        </ContentDialog>
    );
}
