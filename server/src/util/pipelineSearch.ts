import { chainlistDateSearchFields, chainlistDateTokens } from './chainlistSearch';

type PipelineDate = string | Date | null | undefined;
type BlueprintRef = { name: string };
export type PipelineSearchPerson = { name: string; designation?: string; department?: string };
type FindPerson = (id: string) => PipelineSearchPerson | undefined;

const peopleFields = (ids: readonly string[], findPerson: FindPerson) =>
    ids.flatMap((id) => {
        const employee = findPerson(id);
        return employee ? [employee.name, employee.designation, employee.department] : [];
    });

const dateFormatters = new Map<string, Intl.DateTimeFormat>();

const dateFields = (timeZone: string, ...values: PipelineDate[]) => {
    const formatter =
        dateFormatters.get(timeZone) ??
        new Intl.DateTimeFormat('en-GB', { timeZone, day: '2-digit', month: '2-digit', year: 'numeric' });
    dateFormatters.set(timeZone, formatter);
    return values.flatMap((value) => {
        if (!value) return [];
        const date = new Date(value);
        if (!Number.isFinite(date.getTime())) return [];
        const dateTokens = chainlistDateTokens(date, timeZone);
        const [weekday, month, day, year] = dateTokens.split(' ');
        const calendarDate = formatter.format(date);
        return [
            ...chainlistDateSearchFields(date, timeZone),
            `${weekday?.slice(0, 3)} ${month?.slice(0, 3)} ${day}, ${year}`,
            calendarDate,
            calendarDate.split('/').reverse().join('-'),
        ];
    });
};

export const blueprintSearchFields = (
    blueprint: BlueprintRef & {
        description: string;
        created_at: PipelineDate;
        updated_at: PipelineDate;
        parents: BlueprintRef[];
        steps: (BlueprintRef & {
            position: number;
            doer_ids: string[];
            link_blueprint?: BlueprintRef | null;
        })[];
    },
    timeZone: string,
    findPerson: FindPerson,
) => [
    blueprint.name,
    blueprint.description,
    ...dateFields(timeZone, blueprint.created_at, blueprint.updated_at),
    ...(blueprint.parents.length
        ? [`${blueprint.parents.length} parent${blueprint.parents.length === 1 ? '' : 's'}`]
        : []),
    ...blueprint.parents.map(({ name }) => name),
    ...blueprint.steps.flatMap((step) => [
        step.name,
        step.position,
        step.link_blueprint?.name,
        ...peopleFields(step.doer_ids, findPerson),
    ]),
];

export const projectSearchFields = (
    project: {
        name: string;
        blueprint: BlueprintRef;
        start_number: number | null;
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
    project.start_number,
    ...peopleFields([...project.doer_ids, ...project.doer_list], findPerson),
    ...dateFields(timeZone, project.created_at, project.updated_at),
];

export const repeatingPipelineSearchFields = (
    repeating: {
        name: string;
        blueprint: BlueprintRef;
        project: BlueprintRef;
        frequency: string;
        starts_at: PipelineDate;
        created_at: PipelineDate;
    },
    timeZone: string,
) => [
    repeating.name,
    repeating.blueprint.name,
    repeating.project.name,
    repeating.frequency,
    ...dateFields(timeZone, repeating.starts_at, repeating.created_at),
];
