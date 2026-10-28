import { useEffect, useRef, useState } from 'react';
import { useDialogSourceSync } from 'components';
import { useHasWriteAccess } from 'providers/AuthProvider';
import { useToastContext } from 'providers/ToastProvider';
import { API_ORIGIN } from 'services/apiOrigin';
import { buildExamplePayload, isFormSettingEdited, rebaseFormSetting } from './FormSettingsDialog.model';
import type { FormSettingsDialogProps } from './FormSettingsDialog.types';
import type { ChainlistFormSetting } from 'features/chainlists/shared/series/ProjectItem.types';

export function useFormSettingsDialogViewModel({
    isOpen,
    canEdit,
    projectId,
    blueprintId,
    schema,
    formSetting,
    onSaveSettings,
}: Pick<
    FormSettingsDialogProps,
    'isOpen' | 'canEdit' | 'projectId' | 'blueprintId' | 'schema' | 'formSetting' | 'onSaveSettings'
>) {
    const [formSettingDraft, setFormSettingDraft] = useState(formSetting);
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
    const canViewIntegrationDetails = useHasWriteAccess('CHAINLISTS');

    useEffect(() => {
        if (isOpen) {
            setFormSettingDraft(formSetting);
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
    const bodyJson = buildExamplePayload(schema, `/api/v1${basePath}/form/upload`);

    const copyToClipboard = (value: string, label: string) => {
        if (navigator.clipboard?.writeText) {
            navigator.clipboard.writeText(value);
            enqueue({ message: `${label} copied to clipboard` });
        } else {
            enqueue({ message: 'Clipboard is not available' });
        }
    };

    const handleToggle = (key: keyof ChainlistFormSetting) => (checked: boolean) => {
        if (!canEdit) return;
        setFormSettingDraft((prev) => ({ ...prev, [key]: checked }));
    };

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
        handleSave,
        canViewIntegrationDetails,
    };
}
