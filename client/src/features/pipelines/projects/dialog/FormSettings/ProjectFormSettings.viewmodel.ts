import { useEffect, useRef, useState } from 'react';
import { useAuthContext } from 'providers/AuthProvider';
import { useToastContext } from 'providers/ToastProvider';
import { useIdSet } from 'hooks/useIdSet';
import { useSocketEvents } from 'hooks/useSocketEvents';
import { useSocketReconnectTick } from 'hooks/useSocketReconnectTick';
import { ApiEndpoint, apiCall, failureMessage, throwOnFailure } from 'services/apiClient';
import { getCachedTimelineRows } from 'features/chainlists/timeline/series/TimelineView.cache';
import { pipelinePreviewStore } from 'features/chainlists/shared/utility/pendingPipelineChanges';
import type { ChainlistFormSetting } from 'features/chainlists/shared/series/ProjectItem.types';
import type { FormFieldConfig } from 'components/FormEngine';
import { DEFAULT_FORM_SETTING, isFormSettingEdited } from './FormSettingsDialog.model';

type FormEntry = {
    blueprint_id: string;
    name: string;
    form: FormFieldConfig[];
    start_number: number | null;
    setting: ChainlistFormSetting | null;
};

export function useProjectFormSettings(canWrite: boolean, writeLocked: boolean) {
    const [projectId, setProjectId] = useState<string | null>(null);
    const { user } = useAuthContext();
    const ownerId = user?.id;
    const { enqueue } = useToastContext();
    const pending = useIdSet();
    const [requestedOpen, setOpen] = useState(false);
    const open = requestedOpen && canWrite;
    const canEdit = canWrite && !writeLocked;
    const [entries, setEntries] = useState<FormEntry[]>([]);
    const [blueprintId, setBlueprintId] = useState<string | null>(null);
    const [restored, setRestored] = useState<ChainlistFormSetting | null>(null);
    const [serials, setSerials] = useState<Record<string, number>>({});
    const [loading, setLoading] = useState(false);
    const latestSettings = useRef(new Map<string, ChainlistFormSetting>());
    const reconnectTick = useSocketReconnectTick();
    const [schemaRevision, setSchemaRevision] = useState(0);

    useEffect(() => {
        if (!open || !projectId) return;
        let active = true;
        latestSettings.current.clear();
        setLoading(true);
        void apiCall<FormEntry[]>(ApiEndpoint.pipeline.projectFormSettings, { params: { projectId } })
            .then((response) => {
                if (!active) return;
                if (!response.success || !response.data) throwOnFailure(response, 'Failed to load form settings');
                const forms = response.data!;
                setEntries(
                    forms.map((item) => ({
                        ...item,
                        setting: latestSettings.current.get(item.blueprint_id) ?? item.setting,
                    })),
                );
                setBlueprintId((current) =>
                    forms.some(({ blueprint_id }) => blueprint_id === current)
                        ? current
                        : (forms[0]?.blueprint_id ?? null),
                );
            })
            .catch((error: unknown) => {
                if (active) enqueue({ message: failureMessage(error, 'Failed to load form settings') });
            })
            .finally(() => {
                if (active) setLoading(false);
            });
        return () => {
            active = false;
        };
    }, [projectId, open, reconnectTick, schemaRevision, enqueue]);

    useEffect(() => {
        if (!open || !projectId || !ownerId) return;
        let active = true;
        void getCachedTimelineRows(ownerId).then((rows) => {
            if (!active) return;
            const current: Record<string, number> = {};
            for (const { project_id, blueprint_id, row } of rows) {
                if (project_id === projectId)
                    current[blueprint_id] = Math.max(current[blueprint_id] ?? 0, row.serial_number);
            }
            setSerials((previous) => {
                for (const [id, serial] of Object.entries(previous)) current[id] = Math.max(current[id] ?? 0, serial);
                return current;
            });
        });
        return () => {
            active = false;
        };
    }, [projectId, open, ownerId]);

    useSocketEvents(
        {
            'chainlists:project:form-setting:modify': ({ project_id, blueprint_id, ...next }) => {
                if (project_id !== projectId || !open) return;
                const setting = { ...next, setting_password_protect_form: next.setting_password_protect_form ?? null };
                latestSettings.current.set(blueprint_id, setting);
                setEntries((previous) =>
                    previous.map((entry) => (entry.blueprint_id === blueprint_id ? { ...entry, setting } : entry)),
                );
            },
            'forms:change': (change) => {
                if (open && change.kind === 'schema') {
                    latestSettings.current.clear();
                    setSchemaRevision((previous) => previous + 1);
                }
            },
            'chainlists:timeline:row:create': (change) => {
                if (change.project_id !== projectId) return;
                setSerials((previous) => ({
                    ...previous,
                    [change.blueprint_id]: Math.max(previous[change.blueprint_id] ?? 0, change.row.serial_number),
                }));
            },
            'pipelines:project:remove': ({ id }) => {
                if (id === projectId) setOpen(false);
            },
        },
        [projectId, open],
    );

    const entry = entries.find(({ blueprint_id }) => blueprint_id === blueprintId);
    const baseline = entry?.setting ?? DEFAULT_FORM_SETTING;
    const start = (id: string) => {
        if (!canEdit) return;
        setProjectId(id);
        latestSettings.current.clear();
        setEntries([]);
        setBlueprintId(null);
        setRestored(null);
        setSerials({});
        setLoading(true);
        setOpen(true);
    };
    const close = () => setOpen(false);
    const select = (id: string | null) => {
        setRestored(null);
        setBlueprintId(id);
    };

    const save = (setting: ChainlistFormSetting) => {
        if (!canEdit || !entry || !blueprintId || !projectId || !isFormSettingEdited(setting, baseline)) return;
        close();
        const clearPreview = pipelinePreviewStore.stage(ownerId, {
            kind: 'formSetting',
            id: projectId,
            blueprintId,
            setting,
        });
        pending.add(projectId);
        const clearPending = () => {
            clearPreview();
            pending.remove(projectId);
        };
        const body = {
            ...setting,
            setting_password_protect_form:
                setting.setting_password_protect_form === baseline.setting_password_protect_form
                    ? undefined
                    : setting.setting_password_protect_form,
            serial_number_limit:
                (setting.serial_number_limit ?? null) === (baseline.serial_number_limit ?? null)
                    ? undefined
                    : (setting.serial_number_limit ?? null),
            date_limit:
                (setting.date_limit ?? null) === (baseline.date_limit ?? null)
                    ? undefined
                    : (setting.date_limit ?? null),
        };
        enqueue({
            message: 'Form will be updated',
            undo: true,
            onCommit: async () => {
                try {
                    const result = await apiCall(ApiEndpoint.pipeline.projectFormSetting, {
                        params: { projectId, blueprintId },
                        body,
                        queueOnOffline: true,
                    });
                    if (!result.success) throwOnFailure(result, 'Failed to update form settings');
                } catch (error) {
                    enqueue({ message: failureMessage(error, 'Failed to update form settings'), immediate: true });
                    throw error;
                } finally {
                    clearPending();
                }
            },
            onUndo: clearPending,
            restore: () => {
                setProjectId(projectId);
                setEntries([entry]);
                latestSettings.current.clear();
                setBlueprintId(blueprintId);
                setRestored(setting);
                setOpen(true);
            },
        });
    };

    return {
        projectId,
        pendingProjects: pending.ids,
        open,
        start,
        close,
        save,
        select,
        loading,
        entries,
        entry,
        restored,
        baseline,
        nextSerialNumber: Math.max(entry?.start_number ?? 1, (blueprintId ? (serials[blueprintId] ?? 0) : 0) + 1),
    };
}
