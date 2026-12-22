import { findProjectForms } from '@shared/project-forms';
import DeviceHubTwoToneIcon from '@mui/icons-material/DeviceHubTwoTone';
import ArchitectureTwoToneIcon from '@mui/icons-material/ArchitectureTwoTone';
import RepeatTwoToneIcon from '@mui/icons-material/RepeatTwoTone';
import type { Employee } from 'providers/EmployeeProvider';
import { jsonEqual, mergeById, replaceByIdStable } from 'utils/pagination';
import type {
    BlueprintRef,
    PipelineBlueprintData,
    PipelineStep,
} from 'features/pipelines/blueprints/series/BlueprintItem.types';
import type { PipelineProjectData } from 'features/pipelines/projects/series/ProjectItem.types';
import type { BlueprintDialogPayload } from 'features/pipelines/blueprints/dialog/Blueprint';
import type { StepDialogPayload } from 'features/pipelines/blueprints/dialog/Step';
import type { LinkStepDialogPayload } from 'features/pipelines/blueprints/dialog/LinkStep';
import type { ModifyProjectPayload } from 'features/pipelines/projects/dialog/ModifyProject';
import type { TimeOrder } from 'utils/sortOrder';

export const MAX_BLUEPRINTS = 100;
export const MAX_STEPS_PER_BLUEPRINT = 100;

export function replaceWithPendingItems<T extends { id: string }>(
    previous: T[],
    confirmed: T[],
    pendingIds: ReadonlySet<string>,
): T[] {
    return replaceByIdStable(
        previous,
        mergeById(
            confirmed.filter(({ id }) => !pendingIds.has(id)),
            previous.filter(({ id }) => pendingIds.has(id)),
        ),
        jsonEqual,
    );
}

export function sortNewestFirst<T extends { id: string; created_at: string }>(
    items: T[],
    order: TimeOrder = 'NEW',
): T[] {
    const hasCreationDates = items.every((item) => item.created_at);
    const sorted = [...items].sort(
        (a, b) => (hasCreationDates ? b.created_at.localeCompare(a.created_at) : 0) || b.id.localeCompare(a.id),
    );
    return order === 'OLD' ? sorted.reverse() : sorted;
}

export const TABS = [
    {
        id: 'BLUEPRINTS',
        label: 'Blueprints',
        icon: DeviceHubTwoToneIcon,
        tooltip: 'Create blueprint',
        noun: 'blueprint',
        hint: 'Search blueprints…',
    },
    {
        id: 'PROJECTS',
        label: 'Projects',
        icon: ArchitectureTwoToneIcon,
        tooltip: 'Create project',
        noun: 'project',
        hint: 'Search projects…',
    },
    {
        id: 'REPEATING',
        label: 'Repeating',
        icon: RepeatTwoToneIcon,
        tooltip: 'Create repeating chaintask',
        noun: 'repeating chaintask',
        hint: 'Search repeating chaintasks…',
    },
] as const;

const resolveEmployees = (ids: string[] | undefined, employees: Employee[]): Employee[] =>
    (ids ?? []).map((id) => employees.find((e) => e.id === id)).filter((e): e is Employee => !!e);

export const toBlueprintDialogPayload = (
    blueprint: Pick<PipelineBlueprintData, 'name' | 'description'>,
): BlueprintDialogPayload => ({ name: blueprint.name, description: blueprint.description });

export const toModifyProjectPayload = (project: PipelineProjectData, employees: Employee[]): ModifyProjectPayload => ({
    name: project.name,
    doers: resolveEmployees(project.doer_ids, employees),
    doer_mode: project.doer_mode ?? 'EVERYONE',
    doer_ids: project.doer_list ?? [],
    project_id: project.id,
});

export const toStepDialogPayload = (step: PipelineStep, employees: Employee[]): StepDialogPayload => ({
    doers: resolveEmployees(step.doer_ids, employees),
    name: step.name,
    color: step.color,
    duration: step.duration,
    setting_async_mode: step.setting_async_mode,
    setting_inherit_time: step.setting_inherit_time,
    setting_examine_timetable: step.setting_examine_timetable,
    setting_notify_doers: step.setting_notify_doers,
    setting_choose_doer: step.setting_choose_doer,
    setting_remarks: step.setting_remarks,
    setting_form_submit: step.setting_form_submit,
    form_links: step.form_links,
    setting_file_upload: step.setting_file_upload,
    setting_record_location: step.setting_record_location,
    setting_additional_duration: step.setting_additional_duration,
    setting_utility_mode: step.setting_utility_mode,
    setting_yes_action: step.setting_yes_action,
    setting_yes_jump_step_id: step.setting_yes_jump_step_id,
    setting_no_action: step.setting_no_action,
    setting_no_jump_step_id: step.setting_no_jump_step_id,
    setting_skip_action: step.setting_skip_action,
    setting_skip_jump_step_id: step.setting_skip_jump_step_id,
});

export const toLinkStepDialogPayload = (step: PipelineStep): LinkStepDialogPayload => ({
    name: step.name,
    color: step.color,
    linkBlueprintId: step.link_blueprint?.id ?? '',
    setting_async_mode: step.setting_async_mode,
    setting_independent_form: step.setting_independent_form,
    setting_forward_uploads: step.setting_forward_uploads,
    setting_computed_columns: step.setting_computed_columns,
    formula_data: step.formula_data,
});

const parentsKey = (parents: BlueprintRef[]): string =>
    parents
        .map((parent) => `${parent.id}:${parent.name}`)
        .sort()
        .join('|');

const withLiveLinkNames = (blueprint: PipelineBlueprintData, nameById: Map<string, string>): PipelineBlueprintData => {
    const isStale = (step: PipelineStep) =>
        !!step.link_blueprint &&
        nameById.has(step.link_blueprint.id) &&
        nameById.get(step.link_blueprint.id) !== step.link_blueprint.name;
    if (!blueprint.steps.some(isStale)) return blueprint;
    return {
        ...blueprint,
        steps: blueprint.steps.map((step) =>
            isStale(step)
                ? { ...step, link_blueprint: { ...step.link_blueprint!, name: nameById.get(step.link_blueprint!.id)! } }
                : step,
        ),
    };
};

export const withLiveProjectForms = (
    projects: PipelineProjectData[],
    blueprints: PipelineBlueprintData[],
): PipelineProjectData[] => {
    const blueprintsById = new Map(blueprints.map((blueprint) => [blueprint.id, blueprint]));
    return projects.map((project) => {
        const root = blueprintsById.get(project.blueprint.id);
        if (!root) return project;

        const { forms, complete } = findProjectForms(root.id, blueprintsById);
        const previousForms = project.forms;
        const settings = new Map(previousForms?.map((form) => [form.blueprint_id, form.setting]));
        const entries = complete
            ? forms.map(({ id, name, form }) => ({
                  blueprint_id: id,
                  name,
                  form: id === root.id ? form.filter(({ type }) => type !== 'serial') : form,
                  start_number: id === root.id ? project.start_number : null,
                  setting: settings.get(id) ?? null,
              }))
            : previousForms?.map((entry) => ({
                  ...entry,
                  name: blueprintsById.get(entry.blueprint_id)?.name ?? entry.name,
              }));
        if (root.name === project.blueprint.name && jsonEqual(entries ?? [], previousForms ?? [])) return project;
        return { ...project, blueprint: { ...project.blueprint, name: root.name }, forms: entries };
    });
};

export const withLinkedParents = (blueprints: PipelineBlueprintData[]): PipelineBlueprintData[] => {
    const nameById = new Map(blueprints.map((blueprint) => [blueprint.id, blueprint.name]));
    const linksByTarget = new Map<string, { parent: BlueprintRef; independent: boolean }[]>();
    for (const blueprint of blueprints) {
        for (const step of blueprint.steps) {
            if (step.type !== 'LINK' || !step.link_blueprint) continue;
            const links = linksByTarget.get(step.link_blueprint.id) ?? [];
            links.push({
                parent: { id: blueprint.id, name: blueprint.name },
                independent: step.setting_independent_form,
            });
            linksByTarget.set(step.link_blueprint.id, links);
        }
    }
    return blueprints.map((stored) => {
        const blueprint = withLiveLinkNames(stored, nameById);
        const links = linksByTarget.get(blueprint.id) ?? [];
        const parents = links.map((link) => link.parent);
        const independent = links.some((link) => link.independent);
        return parentsKey(parents) === parentsKey(blueprint.parents) &&
            independent === blueprint.setting_independent_form
            ? blueprint
            : { ...blueprint, parents, setting_independent_form: independent };
    });
};

export const withPendingNewProjects = (
    blueprints: PipelineBlueprintData[],
    pendingProjectsByBlueprint: Record<string, Set<string>>,
    isTemporary: (projectId: string) => boolean,
): PipelineBlueprintData[] =>
    blueprints.map((blueprint) =>
        !blueprint.has_projects && [...(pendingProjectsByBlueprint[blueprint.id] ?? [])].some(isTemporary)
            ? { ...blueprint, has_projects: true }
            : blueprint,
    );
