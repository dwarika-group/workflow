import { chainlistDateSearchFields, stepSummarySearchFields } from './chainlistSearch';

import { FREQUENCY_LABEL } from './repeatDay';

const dateFields = (timeZone: string, ...values: PipelineDate[]) =>
    values.flatMap((value) => chainlistDateSearchFields(value, timeZone));

type PipelineDate = string | Date | null | undefined;
type BlueprintRef = { name: string };
export type PipelineSearchPerson = { name: string; designation?: string; department?: string };
type FindPerson = (id: string) => PipelineSearchPerson | undefined;

const peopleFields = (ids: readonly string[], findPerson: FindPerson) =>
    ids.flatMap((id) => {
        const employee = findPerson(id);
        return employee ? [employee.name, employee.designation, employee.department] : [];
    });

export const blueprintSearchFields = (
    blueprint: BlueprintRef & {
        description: string;
        project_names?: string[];
        created_at: PipelineDate;
        updated_at: PipelineDate;
        parents: BlueprintRef[];
        steps: (BlueprintRef & {
            position: number;
            type: string;
            duration: number;
            setting_async_mode: boolean;
            setting_utility_mode: boolean;
            doer_ids: string[];
            link_blueprint?: BlueprintRef | null;
        })[];
    },
    timeZone: string,
    findPerson: FindPerson,
) => [
    blueprint.name,
    blueprint.description,
    ...(blueprint.project_names ?? []),
    ...dateFields(timeZone, blueprint.created_at, blueprint.updated_at),
    ...(blueprint.parents.length
        ? [`${blueprint.parents.length} parent${blueprint.parents.length === 1 ? '' : 's'}`]
        : []),
    ...blueprint.parents.map(({ name }) => name),
    ...blueprint.steps.flatMap((step) => [
        ...stepSummarySearchFields(step),
        step.link_blueprint?.name,
        ...peopleFields(step.doer_ids, findPerson),
    ]),
];

export const projectSearchFields = (
    project: {
        name: string;
        blueprint: BlueprintRef;
        start_number: number | null;
        forms?: readonly BlueprintRef[];
        doer_ids: string[];
        doer_list: string[];
        created_at: PipelineDate;
        updated_at: PipelineDate;
    },
    timeZone: string,
    findPerson: FindPerson,
) => [
    project.name,
    project.blueprint.name,
    ...(project.forms?.map(({ name }) => name) ?? []),
    project.start_number,
    ...peopleFields([...project.doer_ids, ...project.doer_list], findPerson),
    ...dateFields(timeZone, project.created_at, project.updated_at),
];

export const projectFormSearchFields = (
    card: Omit<Parameters<typeof projectSearchFields>[0], 'start_number' | 'doer_list'> & {
        setting_internal_form_enabled: boolean;
    },
    blueprint:
        | {
              steps: readonly BlueprintRef[];
              form: readonly { label: string; hint?: string; options?: unknown }[];
          }
        | undefined,
    timeZone: string,
    findPerson: FindPerson,
) => [
    ...projectSearchFields({ ...card, start_number: null, doer_list: [] }, timeZone, findPerson),
    ...(blueprint?.steps.map(({ name }) => name) ?? []),
    ...(blueprint?.form.flatMap(({ label, hint, options }) => [label, hint, options]) ?? []),
    card.setting_internal_form_enabled ? 'Accepting responses' : 'Closed',
];

export const repeatingPipelineSearchFields = (
    repeating: {
        name: string;
        blueprint: BlueprintRef;
        project: BlueprintRef;
        frequency: string;
        doer_ids?: string[];
        starts_at: PipelineDate;
        created_at: PipelineDate;
    },
    timeZone: string,
    findPerson: FindPerson,
) => [
    repeating.name,
    repeating.blueprint.name,
    repeating.project.name,
    repeating.frequency,
    FREQUENCY_LABEL[repeating.frequency as keyof typeof FREQUENCY_LABEL],
    ...peopleFields(repeating.doer_ids ?? [], findPerson),
    ...dateFields(timeZone, repeating.starts_at, repeating.created_at),
];

type NamedPipelineRecord = { id: string; name: string; blueprint?: { name: string } };

export function sortPipelineNames<T extends NamedPipelineRecord>(rows: readonly T[], order: 'NEWEST' | 'OLDEST'): T[] {
    const direction = order === 'OLDEST' ? -1 : 1;
    return [...rows].sort(
        (a, b) =>
            direction *
            (a.name.localeCompare(b.name) ||
                (a.blueprint?.name ?? '').localeCompare(b.blueprint?.name ?? '') ||
                a.id.localeCompare(b.id)),
    );
}
