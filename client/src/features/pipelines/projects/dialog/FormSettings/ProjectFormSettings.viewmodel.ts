import { PipelineConflict, pipelineMutation } from 'features/pipelines/shared/service/PipelineService';
import { useEffect, useState } from 'react';
import { useAuthContext } from 'providers/AuthProvider';
import { useToastContext } from 'providers/ToastProvider';
import { useIdSet } from 'hooks/useIdSet';
import { useSocketEvents } from 'hooks/useSocketEvents';
import { ApiEndpoint, failureMessage, throwOnFailure } from 'services/apiClient';
import { TIMELINE_ROWS_STORE } from 'features/chainlists/timeline/series/TimelineView.cache';
import type { StoredTimelineRow } from 'features/chainlists/timeline/series/TimelineView.cache';
import { readStoredList } from 'services/indexedDb';
import { pipelinePreviewStore } from 'features/chainlists/shared/utility/pendingPipelineChanges';
import type { FormSettingDraft } from './FormSettingsDialog.types';
import { socket } from 'services/socketClient';
import type { PipelineProjectData, ProjectFormEntry } from 'features/pipelines/projects/series/ProjectItem.types';
import { DEFAULT_FORM_SETTING, isFormSettingEdited } from './FormSettingsDialog.model';

export function useProjectFormSettings(canWrite: boolean, writeLocked: boolean) {
    const [project, setProject] = useState<PipelineProjectData | null>(null);
    const projectId = project?.id ?? null;
    const { user } = useAuthContext();
    const ownerId = user?.id;
    const { enqueue } = useToastContext();
    const pending = useIdSet();
    const [requestedOpen, setOpen] = useState(false);
    const open = requestedOpen && canWrite;
    const canEdit = canWrite && !writeLocked;
    const [blueprintId, setBlueprintId] = useState<string | null>(null);
    const [restored, setRestored] = useState<FormSettingDraft | null>(null);
    const [serials, setSerials] = useState<Record<string, number>>({});
    const [frozenEntry, setFrozenEntry] = useState<ProjectFormEntry | null>(null);

    useEffect(() => {
        if (!open || !projectId || !ownerId) return;
        let active = true;
        void readStoredList<StoredTimelineRow>(ownerId, TIMELINE_ROWS_STORE).then((rows) => {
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
            'pipelines:project:modify': ({ project: updated }) => {
                if (updated.id !== projectId || !updated.forms) return;
                setProject(updated);
                if (blueprintId && !updated.forms.some((form) => form.blueprint_id === blueprintId)) setOpen(false);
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
        [projectId, blueprintId],
    );

    const entry = project?.forms?.find((form) => form.blueprint_id === blueprintId) ?? frozenEntry;
    const baseline = entry?.setting ?? DEFAULT_FORM_SETTING;
    const start = (record: PipelineProjectData, id: string) => {
        const form = record.forms?.find((item) => item.blueprint_id === id);
        if (!canEdit || !form) return;
        setProject(record);
        setFrozenEntry(form);
        setBlueprintId(id);
        setRestored(null);
        setSerials({});
        setOpen(true);
    };
    const close = () => setOpen(false);

    const save = (setting: FormSettingDraft) => {
        if (!canEdit || !entry || !blueprintId || !projectId || !isFormSettingEdited(setting, baseline)) return;
        close();
        const { setting_password_protect_form: password, password_required, ...values } = setting;
        const clearPreview = pipelinePreviewStore.stage(ownerId, {
            kind: 'formSetting',
            id: projectId,
            blueprintId,
            setting: { ...values, password_required },
        });
        pending.add(projectId);
        const clearPending = () => {
            clearPreview();
            pending.remove(projectId);
        };
        const body = {
            ...values,
            setting_password_protect_form: password,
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
                    const result = await pipelineMutation<{ project: PipelineProjectData }>(
                        ApiEndpoint.pipeline.projectFormSetting,
                        {
                            params: { projectId, blueprintId },
                            body,
                            queueOnOffline: typeof password !== 'string',
                        },
                    );
                    if (!result.success || !result.data) throwOnFailure(result, 'Failed to update form settings');
                    socket.emitLocal('pipelines:project:modify', { project: result.data!.project });
                } catch (error) {
                    if (error instanceof PipelineConflict) return;
                    enqueue({ message: failureMessage(error, 'Failed to update form settings'), immediate: true });
                    throw error;
                } finally {
                    clearPending();
                }
            },
            onUndo: clearPending,
            restore: () => {
                setProject((current) => (current?.id === projectId ? current : project));
                setFrozenEntry(entry);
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

        entry,
        restored,
        baseline,
        nextSerialNumber: Math.max(entry?.start_number ?? 1, (blueprintId ? (serials[blueprintId] ?? 0) : 0) + 1),
    };
}
