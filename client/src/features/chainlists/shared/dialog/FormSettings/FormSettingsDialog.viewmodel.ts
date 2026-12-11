import zonedDayjs from 'utils/dayjs';
import type { Dayjs } from 'dayjs';
import { useEffect, useRef, useState } from 'react';
import { useDialogSourceSync } from 'components';
import { useModuleMode } from 'providers/AuthProvider';
import { useFrozenWhileOpen } from 'hooks/useFrozenWhileOpen';
import { useToastContext } from 'providers/ToastProvider';
import { API_ORIGIN } from 'services/apiOrigin';
import {
    FORM_PASSWORD_HEADER,
    FORM_PASSWORD_MAX_CHARS,
    FORM_PASSWORD_MIN_CHARS,
    FORM_PASSWORD_REQUIRED,
    generateFormPassword,
    isValidFormPassword,
} from 'features/chainlists/shared/utility/formPassword';
import {
    buildExamplePayload,
    formPasswordOf,
    isFormSettingEdited,
    rebaseFormSetting,
} from './FormSettingsDialog.model';
import type { FormSettingsDialogProps } from './FormSettingsDialog.types';

export function useFormSettingsDialogViewModel({
    isOpen,
    canEdit,
    projectId,
    blueprintId,
    form,
    formSetting,
    onSaveSettings,
}: Pick<
    FormSettingsDialogProps,
    'isOpen' | 'canEdit' | 'projectId' | 'blueprintId' | 'form' | 'formSetting' | 'onSaveSettings'
>) {
    const [formSettingDraft, setFormSettingDraft] = useState(formSetting);
    const [showPassword, setShowPassword] = useState(false);
    const initialFormSettingRef = useRef(formSetting);
    const { enqueue } = useToastContext();
    useDialogSourceSync({
        isOpen,
        source: formSetting,
        isDirty: () => isFormSettingEdited(formSettingDraft, initialFormSettingRef.current),
        onChange: (incoming, previous) => {
            setFormSettingDraft((draft) => rebaseFormSetting(draft, previous, incoming));
            initialFormSettingRef.current = incoming;
        },
    });
    const canViewIntegrationDetails = useModuleMode('CHAINLISTS').canWrite;

    useEffect(() => {
        if (isOpen) {
            setFormSettingDraft(formSetting);
            setShowPassword(false);
            initialFormSettingRef.current = formSetting;
        }
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [isOpen]);

    const basePath = `/chainlists/project/${projectId}/blueprint/${blueprintId}`;
    const link = `${window.location.origin}/form/${projectId}/${blueprintId}`;
    const apiBase = API_ORIGIN || window.location.origin;
    const endpoint = `${apiBase}/api/v1${basePath}/form/create`;
    const uploadBaseUrl = `${apiBase}/api/v1${basePath}/form/upload`;
    const photoUploadEndpoint = `${uploadBaseUrl}/photo/create`;
    const documentUploadEndpoint = `${uploadBaseUrl}/document/create`;
    const bodyJson = buildExamplePayload(form, `/api/v1${basePath}/form/upload`);

    const copyToClipboard = (value: string, label: string) => {
        if (navigator.clipboard?.writeText) {
            navigator.clipboard.writeText(value);
            enqueue({ message: `${label} copied to clipboard` });
        } else {
            enqueue({ message: 'Clipboard is not available' });
        }
    };

    const handleToggle =
        (key: 'setting_internal_form_enabled' | 'setting_external_form_enabled') => (checked: boolean) => {
            if (!canEdit) return;
            setFormSettingDraft((prev) => ({ ...prev, [key]: checked }));
        };

    const handlePasswordProtectToggle = (checked: boolean) => {
        if (!canEdit) return;
        const password = checked ? generateFormPassword() : null;
        setFormSettingDraft((prev) => ({ ...prev, setting_password_protect_form: password }));
    };

    const handlePasswordChange = (value: string) => {
        if (!canEdit) return;
        setFormSettingDraft((prev) => ({
            ...prev,
            setting_password_protect_form: value.slice(0, FORM_PASSWORD_MAX_CHARS),
        }));
    };

    const limitsEnabled = formSettingDraft.serial_number_limit != null || !!formSettingDraft.response_deadline;
    const handleLimitsToggle = (checked: boolean) => {
        if (!canEdit) return;
        setFormSettingDraft((prev) => ({
            ...prev,
            serial_number_limit: checked ? 1000 : null,
            response_deadline: null,
        }));
    };
    const handleSerialLimitChange = (text: string) => {
        if (!canEdit) return;
        const digits = text.replace(/\D/g, '').slice(0, 6);
        setFormSettingDraft((prev) => ({ ...prev, serial_number_limit: digits ? Number(digits) : null }));
    };
    const handleDeadlineChange = (date: Dayjs | null) => {
        if (!canEdit) return;
        setFormSettingDraft((prev) => ({
            ...prev,
            response_deadline: date?.isValid() ? date.format('YYYY-MM-DD') : null,
        }));
    };
    const deadline = formSettingDraft.response_deadline;
    const today = zonedDayjs().format('YYYY-MM-DD');
    const earliestDeadline = zonedDayjs().add(1, 'day').startOf('day');
    const deadlineInvalid =
        !!deadline && deadline !== initialFormSettingRef.current.response_deadline && deadline <= today;

    const password = formPasswordOf(formSettingDraft);
    const passwordProtected = password !== null;
    let passwordError = '';
    if (password !== null && password !== formPasswordOf(initialFormSettingRef.current)) {
        if (!password) passwordError = FORM_PASSWORD_REQUIRED;
        else if (password.length < FORM_PASSWORD_MIN_CHARS)
            passwordError = `Password must be at least ${FORM_PASSWORD_MIN_CHARS} characters.`;
        else if (!isValidFormPassword(password)) passwordError = 'Use letters, numbers or symbols, without spaces.';
    }
    const passwordValid = !passwordError;
    const shownPassword = useFrozenWhileOpen(password ?? '', passwordProtected);
    const passwordHeader = `${FORM_PASSWORD_HEADER}: ${shownPassword}`;
    const displayedPasswordHeader = showPassword
        ? passwordHeader
        : `${FORM_PASSWORD_HEADER}: ${'•'.repeat(shownPassword.length)}`;

    const handleSave = () => onSaveSettings(formSettingDraft);

    return {
        link,
        endpoint,
        photoUploadEndpoint,
        documentUploadEndpoint,
        bodyJson,
        copyToClipboard,
        formSettingDraft,
        initialFormSettingRef,
        handleToggle,
        limitsEnabled,
        handleLimitsToggle,
        handleSerialLimitChange,
        handleDeadlineChange,
        earliestDeadline,
        deadlineDate: deadline ? zonedDayjs(deadline) : null,
        deadlineInvalid,
        handlePasswordProtectToggle,
        handlePasswordChange,
        shownPassword,
        passwordProtected,
        passwordError,
        passwordValid,
        passwordHeader,
        displayedPasswordHeader,
        showPassword,
        setShowPassword,
        handleSave,
        canViewIntegrationDetails,
    };
}
