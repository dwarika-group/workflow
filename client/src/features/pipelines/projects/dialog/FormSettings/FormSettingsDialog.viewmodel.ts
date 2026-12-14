import zonedDayjs from 'utils/dayjs';
import type { Dayjs } from 'dayjs';
import { useEffect, useRef, useState } from 'react';
import { useDialogSourceSync } from 'components';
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
    isFormPasswordProtected,
    rebaseFormSetting,
} from './FormSettingsDialog.model';
import type { FormSettingsDialogProps } from './FormSettingsDialog.types';

export function useFormSettingsDialogViewModel({
    isOpen,
    canEdit,
    projectId,
    blueprintId,
    form,
    nextSerialNumber,
    formSetting,
    baseline = formSetting,
    onSaveSettings,
}: Pick<
    FormSettingsDialogProps,
    | 'isOpen'
    | 'canEdit'
    | 'projectId'
    | 'blueprintId'
    | 'form'
    | 'nextSerialNumber'
    | 'formSetting'
    | 'baseline'
    | 'onSaveSettings'
>) {
    const [formSettingDraft, setFormSettingDraft] = useState(formSetting);
    const [keepLimitsOpen, setKeepLimitsOpen] = useState(false);
    const [showPassword, setShowPassword] = useState(false);
    const initialFormSettingRef = useRef(baseline);
    const { enqueue } = useToastContext();
    useDialogSourceSync({
        isOpen,
        source: baseline,
        isDirty: () => isFormSettingEdited(formSettingDraft, initialFormSettingRef.current),
        onChange: (incoming, previous) => {
            setFormSettingDraft((draft) => rebaseFormSetting(draft, previous, incoming));
            initialFormSettingRef.current = incoming;
        },
    });

    useEffect(() => {
        if (isOpen) {
            setFormSettingDraft(formSetting);
            setShowPassword(false);
            setKeepLimitsOpen(false);
            initialFormSettingRef.current = baseline;
        }
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [isOpen]);

    const basePath = `/chainlists/projects/${projectId}/blueprints/${blueprintId}`;
    const link = `${window.location.origin}/form/${projectId}/${blueprintId}`;
    const apiBase = API_ORIGIN || window.location.origin;
    const endpoint = `${apiBase}/api/v1${basePath}/form/create`;
    const uploadBaseUrl = `${apiBase}/api/v1${basePath}/form/uploads`;
    const photoUploadEndpoint = `${uploadBaseUrl}/photo/create`;
    const documentUploadEndpoint = `${uploadBaseUrl}/document/create`;
    const bodyJson = buildExamplePayload(form, `/api/v1${basePath}/form/uploads`);

    const [copiedFields, setCopiedFields] = useState<ReadonlySet<string>>(new Set());
    const copyTimers = useRef(new Map<string, number | null>());
    useEffect(() => {
        const timers = copyTimers.current;
        return () => {
            for (const timer of timers.values()) if (timer !== null) window.clearTimeout(timer);
            timers.clear();
        };
    }, []);

    const copyToClipboard = async (value: string, field: string) => {
        const timers = copyTimers.current;
        if (timers.has(field)) return;
        if (!navigator.clipboard?.writeText) {
            enqueue({ message: 'Clipboard is not available' });
            return;
        }

        timers.set(field, null);
        try {
            await navigator.clipboard.writeText(value);
        } catch {
            timers.delete(field);
            enqueue({ message: 'Could not copy to clipboard' });
            return;
        }
        if (!timers.has(field)) return;
        setCopiedFields((previous) => new Set(previous).add(field));
        timers.set(
            field,
            window.setTimeout(() => {
                timers.delete(field);
                setCopiedFields((previous) => new Set([...previous].filter((name) => name !== field)));
            }, 3000),
        );
    };

    const handleToggle =
        (key: 'setting_internal_form_enabled' | 'setting_external_form_enabled') => (checked: boolean) => {
            if (!canEdit) return;
            setFormSettingDraft((prev) => ({ ...prev, [key]: checked }));
        };

    const handlePasswordProtectToggle = (checked: boolean) => {
        if (!canEdit) return;
        const password = checked ? generateFormPassword() : null;
        setFormSettingDraft((prev) => ({
            ...prev,
            password_required: checked,
            setting_password_protect_form: password,
        }));
    };

    const handlePasswordChange = (value: string) => {
        if (!canEdit) return;
        setFormSettingDraft((prev) => ({
            ...prev,
            setting_password_protect_form: value.slice(0, FORM_PASSWORD_MAX_CHARS),
        }));
    };

    const earliestDateLimit = zonedDayjs().add(1, 'day').startOf('day');
    const limitsEnabled =
        keepLimitsOpen || formSettingDraft.serial_number_limit != null || !!formSettingDraft.date_limit;
    const handleLimitsToggle = (checked: boolean) => {
        if (!canEdit) return;
        setKeepLimitsOpen(checked);
        setFormSettingDraft((prev) => ({
            ...prev,
            serial_number_limit: checked && nextSerialNumber <= 999_999 ? nextSerialNumber : null,
            date_limit: checked ? earliestDateLimit.format('YYYY-MM-DD') : null,
        }));
    };
    const handleSerialLimitChange = (text: string) => {
        if (!canEdit) return;
        setKeepLimitsOpen(true);
        const digits = text.replace(/\D/g, '').slice(0, 6);
        setFormSettingDraft((prev) => ({ ...prev, serial_number_limit: digits ? Number(digits) : null }));
    };
    const handleDateLimitChange = (date: Dayjs | null) => {
        if (!canEdit) return;
        setKeepLimitsOpen(true);
        setFormSettingDraft((prev) => ({
            ...prev,
            date_limit: date?.isValid() ? date.format('YYYY-MM-DD') : null,
        }));
    };
    const dateLimit = formSettingDraft.date_limit;
    const today = zonedDayjs().format('YYYY-MM-DD');
    const dateLimitInvalid =
        !!dateLimit && dateLimit !== initialFormSettingRef.current.date_limit && dateLimit <= today;

    const limitsMissing = limitsEnabled && formSettingDraft.serial_number_limit == null && !dateLimit;

    const password = formPasswordOf(formSettingDraft);
    const passwordProtected = isFormPasswordProtected(formSettingDraft);
    let passwordError = '';
    if (password !== null && password !== formPasswordOf(initialFormSettingRef.current)) {
        if (!password) passwordError = FORM_PASSWORD_REQUIRED;
        else if (password.length < FORM_PASSWORD_MIN_CHARS)
            passwordError = `Password must be at least ${FORM_PASSWORD_MIN_CHARS} characters.`;
        else if (!isValidFormPassword(password)) passwordError = 'Use letters, numbers or symbols, without spaces.';
    }
    const passwordValid = !passwordError;
    const shownPassword = useFrozenWhileOpen(password ?? '', passwordProtected);
    const passwordHeader = `${FORM_PASSWORD_HEADER}: ${shownPassword || '<password>'}`;
    const displayedPasswordHeader =
        showPassword || !shownPassword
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
        copiedFields,
        formSettingDraft,
        initialFormSettingRef,
        handleToggle,
        limitsEnabled,
        limitsMissing,
        handleLimitsToggle,
        handleSerialLimitChange,
        handleDateLimitChange,
        earliestDateLimit,
        dateLimitDate: dateLimit ? zonedDayjs(dateLimit) : null,
        dateLimitInvalid,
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
    };
}
