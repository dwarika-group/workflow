import DeviceHubTwoToneIcon from '@mui/icons-material/DeviceHubTwoTone';
import ArchitectureTwoToneIcon from '@mui/icons-material/ArchitectureTwoTone';
import RepeatTwoToneIcon from '@mui/icons-material/RepeatTwoTone';
import type { Employee } from 'providers/EmployeeProvider';
import type { PipelineBlueprintData, PipelineStep } from 'features/pipelines/blueprints/series/BlueprintItem.types';
import type { PipelineProjectData } from 'features/pipelines/projects/series/ProjectItem.types';
import type { BlueprintDialogPayload } from 'features/pipelines/blueprints/dialog/Blueprint';
import type { StepDialogPayload } from 'features/pipelines/blueprints/dialog/Step';
import type { LinkStepDialogPayload } from 'features/pipelines/blueprints/dialog/LinkStep';
import type { ModifyProjectPayload } from 'features/pipelines/projects/dialog/ModifyProject';

export const MAX_BLUEPRINTS = 100;
export const MAX_STEPS_PER_BLUEPRINT = 100;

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
    setting_file_upload: step.setting_file_upload,
    setting_remarks: step.setting_remarks,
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
    setting_independent_schema: step.setting_independent_schema,
    formula_data: step.formula_data,
});
