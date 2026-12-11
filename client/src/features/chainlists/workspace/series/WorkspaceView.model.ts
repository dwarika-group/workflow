import { checklistSearchKeywords, matchesChecklistSearch } from 'utils/searchKeywords';
import type { ChainlistBlueprintData } from 'features/chainlists/shared/series/BlueprintItem.types';
import { withoutRemovedAttachments, withoutRemovedFormFiles } from 'features/chainlists/shared/utility/removedFiles';
import { chainlistDateSearchFields } from '@shared/chainlist-search';
import { getDisabledResolutions } from 'features/chainlists/timeline/series/ProjectTaskRow.model';
import type { WorkspaceTask } from './WorkspaceView.types';

export const WORKSPACE_TASK_GRID_MIN = 560;

export function sortWorkspaceTasks(tasks: WorkspaceTask[], order: 'NEWEST' | 'OLDEST'): WorkspaceTask[] {
    return [...tasks].sort((a, b) => {
        if ((a.planned_at === null) !== (b.planned_at === null)) return a.planned_at === null ? -1 : 1;
        const byDate = (a.planned_at ?? '').localeCompare(b.planned_at ?? '');
        return (order === 'OLDEST' ? byDate : -byDate) || a.id.localeCompare(b.id);
    });
}

export function matchesWorkspaceSearch(
    task: WorkspaceTask,
    term: string,
    people: (string | null | undefined)[] = [],
): boolean {
    const { duration, planned_at, setting_file_upload, attachments } = task;
    const unit =
        duration % 1440 === 0 && duration / 1440 <= 30
            ? { name: 'day', minutes: 1440 }
            : duration % 60 === 0 && duration / 60 <= 23
              ? { name: 'hour', minutes: 60 }
              : { name: 'minute', minutes: 1 };
    const count = duration / unit.minutes;
    const disabledResolutions = getDisabledResolutions(setting_file_upload, attachments.length > 0);
    return matchesChecklistSearch(checklistSearchKeywords(term), [
        task.serial_number,
        ...task.form_data.flatMap(({ data }) => (Array.isArray(data) ? data : [data])),
        task.step_name,
        task.project_name,
        task.blueprint_name,
        ...chainlistDateSearchFields(planned_at, import.meta.env.VITE_TIMEZONE),
        ...chainlistDateSearchFields(task.row_created_at, import.meta.env.VITE_TIMEZONE),
        task.remarks,
        people,
        `${count} ${unit.name}${count === 1 ? '' : 's'}`,
        disabledResolutions.includes('COMPLETED') ? null : 'Yes',
        disabledResolutions.includes('CANCELLED') ? null : 'No',
    ]);
}

export const collectDescendantIds = (blueprints: ChainlistBlueprintData[], rootId: string): Set<string> => {
    const ids = new Set([rootId]);
    let added = true;
    while (added) {
        added = false;
        for (const b of blueprints) {
            if (ids.has(b.id)) continue;
            if (b.parents.some((p) => ids.has(p.id))) {
                ids.add(b.id);
                added = true;
            }
        }
    }
    return ids;
};

export const isEligibleForNewTask = (
    blueprint: ChainlistBlueprintData | undefined,
    stepId: string,
    chosenDoerId: string | null,
    plannedAt: string | null,
    employeeId: string | null,
): boolean => {
    if (!employeeId) return false;
    if (chosenDoerId) return chosenDoerId === employeeId;
    if (!blueprint) return false;
    const step = blueprint.steps.find((s) => s.id === stepId);
    if (!step) return false;
    if (!step.setting_choose_doer || plannedAt) return (step.doer_ids ?? []).includes(employeeId);
    const previousStep = [...blueprint.steps]
        .filter((s) => s.position < step.position)
        .sort((a, b) => b.position - a.position)[0];
    return previousStep ? (previousStep.doer_ids ?? []).includes(employeeId) : false;
};

export const withoutRemovedTaskFiles = (tasks: WorkspaceTask[], removed: ReadonlySet<string>): WorkspaceTask[] => {
    if (removed.size === 0) return tasks;
    let changed = false;
    const next = tasks.map((task) => {
        const attachments = withoutRemovedAttachments(task.attachments, removed);
        const formData = withoutRemovedFormFiles(task.form_data, removed);
        if (attachments === task.attachments && formData === task.form_data) return task;
        changed = true;
        return { ...task, attachments, form_data: formData };
    });
    return changed ? next : tasks;
};
