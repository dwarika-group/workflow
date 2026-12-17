import { searchKeywords, matchesSearchFields } from 'utils/searchKeywords';
import type { ChainlistBlueprintData } from 'features/chainlists/shared/series/BlueprintItem.types';
import { withoutRemovedAttachments, withoutRemovedFormFiles } from 'features/chainlists/shared/utility/removedFiles';
import { taskFileLocation } from 'features/chainlists/shared/utility/chainlistFiles';
import { workspaceSearchFields } from '@shared/chainlist-search';
import { getDisabledResolutions } from 'features/chainlists/timeline/series/ProjectTaskRow.model';
import type { WorkspaceTask } from './WorkspaceView.types';

export const WORKSPACE_TASK_GRID_MIN = 560;

const RESOLUTION_TEXT = [
    ['Yes', 'COMPLETED'],
    ['No', 'CANCELLED'],
] as const;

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
    const disabled = getDisabledResolutions(task.setting_file_upload, task.attachments.length > 0);
    const resolutions = RESOLUTION_TEXT.filter(([, resolution]) => !disabled.includes(resolution)).map(
        ([label]) => label,
    );
    return matchesSearchFields(
        searchKeywords(term),
        workspaceSearchFields(
            { ...task, chooseDoer: task.can_choose_doer },
            import.meta.env.VITE_TIMEZONE || 'UTC',
            resolutions,
            people,
        ),
    );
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
        const attachments = withoutRemovedAttachments(
            task.attachments,
            removed,
            taskFileLocation(task.project_id, task),
        );
        const formData = withoutRemovedFormFiles(task.form_data, removed, {
            projectId: task.project_id,
            blueprintId: task.blueprint_id,
        });
        if (attachments === task.attachments && formData === task.form_data) return task;
        changed = true;
        return { ...task, attachments, form_data: formData };
    });
    return changed ? next : tasks;
};
