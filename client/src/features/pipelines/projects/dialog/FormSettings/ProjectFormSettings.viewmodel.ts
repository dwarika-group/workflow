import { PipelineService } from 'features/pipelines/shared/service/PipelineService';
import { useEffect, useMemo, useState } from 'react';
import { useDialog } from 'components';
import { useAuthContext } from 'providers/AuthProvider';
import { enqueueUndoable, useToastContext } from 'providers/ToastProvider';
import { useIdSet } from 'hooks/useIdSet';
import { useSocketEvents } from 'hooks/useSocketEvents';
import { TIMELINE_ROWS_STORE } from 'features/chainlists/timeline/series/TimelineView.cache';
import type { StoredTimelineRow } from 'features/chainlists/timeline/series/TimelineView.cache';
import { readStoredList } from 'services/indexedDb';
import { pipelinePreviewStore } from 'features/chainlists/shared/utility/pendingPipelineChanges';
import type { FormSettingDraft } from './FormSettingsDialog.types';
import { socket } from 'services/socketClient';
import type { PipelineProjectData, ProjectFormEntry } from 'features/pipelines/projects/series/ProjectItem.types';
import { DEFAULT_FORM_SETTING, isFormSettingEdited } from './FormSettingsDialog.model';

export interface FormSettingsInstance {
    project: PipelineProjectData;
    blueprintId: string;
    frozenEntry: ProjectFormEntry;
    restored: FormSettingDraft | null;
}

const serialKey = (projectId: string, blueprintId: string) => `${projectId}:${blueprintId}`;

export function useProjectFormSettings(canWrite: boolean, writeLocked: boolean) {
    const { user } = useAuthContext();
    const ownerId = user?.id;
    const { enqueue } = useToastContext();
    const pending = useIdSet();
    const dialog = useDialog<FormSettingsInstance>();
    const canEdit = canWrite && !writeLocked;
    const [liveProjects, setLiveProjects] = useState<Record<string, PipelineProjectData>>({});
    const [serials, setSerials] = useState<Record<string, number>>({});
    const openProjectIds = useMemo(
        () =>
            [...new Set(dialog.instances.filter((item) => item.isOpen).map((item) => item.data.project.id))].join(','),
        [dialog.instances],
    );

    useEffect(() => {
        if (!openProjectIds || !ownerId) return;
        const ids = new Set(openProjectIds.split(','));
        let active = true;
        void readStoredList<StoredTimelineRow>(ownerId, TIMELINE_ROWS_STORE).then((rows) => {
            if (!active) return;
            const current: Record<string, number> = {};
            for (const { project_id, blueprint_id, row } of rows) {
                if (!ids.has(project_id)) continue;
                const key = serialKey(project_id, blueprint_id);
                current[key] = Math.max(current[key] ?? 0, row.serial_number);
            }
            setSerials((previous) => {
                const next = { ...previous };
                for (const [key, serial] of Object.entries(current)) next[key] = Math.max(next[key] ?? 0, serial);
                return next;
            });
        });
        return () => {
            active = false;
        };
    }, [openProjectIds, ownerId]);

    useSocketEvents(
        {
            'pipelines:project:modify': ({ project: updated }) => {
                const open = dialog.instances.filter((item) => item.data.project.id === updated.id);
                if (!open.length || !updated.forms) return;
                setLiveProjects((previous) => ({ ...previous, [updated.id]: updated }));
                for (const item of open)
                    if (!updated.forms.some((form) => form.blueprint_id === item.data.blueprintId))
                        dialog.close(item.id);
            },
            'chainlists:timeline:row:create': (change) => {
                const key = serialKey(change.project_id, change.blueprint_id);
                setSerials((previous) => ({
                    ...previous,
                    [key]: Math.max(previous[key] ?? 0, change.row.serial_number),
                }));
            },
            'pipelines:project:remove': ({ id }) => {
                for (const item of dialog.instances) if (item.data.project.id === id) dialog.close(item.id);
            },
        },
        [dialog],
    );

    const projectOf = (instance: FormSettingsInstance) => liveProjects[instance.project.id] ?? instance.project;
    const entryOf = (instance: FormSettingsInstance) =>
        projectOf(instance).forms?.find((form) => form.blueprint_id === instance.blueprintId) ?? instance.frozenEntry;
    const baselineOf = (instance: FormSettingsInstance) => entryOf(instance).setting ?? DEFAULT_FORM_SETTING;
    const nextSerialNumberOf = (instance: FormSettingsInstance) =>
        Math.max(
            entryOf(instance).start_number ?? 1,
            (serials[serialKey(instance.project.id, instance.blueprintId)] ?? 0) + 1,
        );

    const start = (record: PipelineProjectData, id: string) => {
        const form = record.forms?.find((item) => item.blueprint_id === id);
        if (!canEdit || !form) return;
        setLiveProjects((previous) => {
            if (!(record.id in previous)) return previous;
            const next = { ...previous };
            delete next[record.id];
            return next;
        });
        dialog.open({ project: record, blueprintId: id, frozenEntry: form, restored: null });
    };

    const save = (setting: FormSettingDraft, instance: FormSettingsInstance, close: () => void) => {
        const entry = entryOf(instance);
        const baseline = baselineOf(instance);
        const projectId = instance.project.id;
        const { blueprintId } = instance;
        if (!canEdit || !isFormSettingEdited(setting, baseline)) return;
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
        enqueueUndoable(enqueue, {
            message: 'Form will be updated',
            failure: 'Failed to update form settings',
            commit: () => PipelineService.updateProjectFormSetting(projectId, blueprintId, body),
            onSuccess: (project) => {
                if (project) socket.emitLocal('pipelines:project:modify', { project });
            },
            settle: clearPending,
            reopen: () =>
                dialog.open({ ...instance, project: projectOf(instance), frozenEntry: entry, restored: setting }),
        });
    };

    return {
        dialog,
        canWrite,
        pendingProjects: pending.ids,
        start,
        save,
        entryOf,
        baselineOf,
        nextSerialNumberOf,
    };
}
