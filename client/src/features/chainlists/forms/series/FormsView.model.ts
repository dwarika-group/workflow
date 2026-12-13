import { projectFormSearchFields, type PipelineSearchPerson } from '@shared/pipeline-search';
import { TIMEZONE } from 'utils/dayjs';
import { checklistSearchKeywords, matchesChecklistSearch } from 'utils/searchKeywords';
import type { ChainlistBlueprintData } from 'features/chainlists/shared/series/BlueprintItem.types';
import type { ChainlistProjectData } from 'features/chainlists/shared/series/ProjectItem.types';
import { getReachableBlueprints } from 'features/chainlists/timeline/utility/blueprintReachability';
import type { FormCard } from './FormsView.types';

export function previewFormCards(
    items: FormCard[],
    projects: ChainlistProjectData[],
    confirmedProjects: ChainlistProjectData[],
    blueprints: ChainlistBlueprintData[],
    pending: ReadonlySet<string>,
    employeeId: string | null,
    write: boolean,
    order: 'NEWEST' | 'OLDEST',
    query: string,
    getEmployeeById: (id: string) => PipelineSearchPerson | undefined,
): FormCard[] {
    if (!pending.size) return items;
    const projectsById = new Map(projects.map((project) => [project.id, project]));
    const blueprintsById = new Map(blueprints.map((blueprint) => [blueprint.id, blueprint]));
    const terms = checklistSearchKeywords(query);
    const matches = (card: FormCard) => {
        if (!terms.length) return true;
        const blueprint = blueprintsById.get(card.blueprint.id);
        return matchesChecklistSearch(terms, projectFormSearchFields(card, blueprint, TIMEZONE, getEmployeeById));
    };
    const updated = items.flatMap((item) => {
        const project = projectsById.get(item.project_id);
        if (pending.has(item.project_id) && !project) return [];
        const blueprint = blueprintsById.get(item.blueprint.id);
        if (pending.has(item.blueprint.id) && !blueprint?.steps.length) return [];
        const preview = {
            ...item,
            name: project?.name ?? item.name,
            setting_internal_form_enabled:
                project?.form_settings[item.blueprint.id]?.setting_internal_form_enabled ??
                item.setting_internal_form_enabled,
            blueprint: { ...item.blueprint, name: blueprint?.name ?? item.blueprint.name },
        };
        return pending.has(item.project_id) || pending.has(item.blueprint.id)
            ? matches(preview)
                ? [preview]
                : []
            : [item];
    });
    const presentIds = new Set(updated.map(({ id }) => id));
    const confirmedIds = new Set(confirmedProjects.map(({ id }) => id));
    for (const project of projects) {
        if (!pending.has(project.id) || (!query && confirmedIds.has(project.id))) continue;
        const family = getReachableBlueprints(blueprints, project.blueprint.id);
        const assigned = [...new Set(family.flatMap(({ steps }) => steps.flatMap(({ doer_ids }) => doer_ids)))];
        if (!write && !assigned.includes(employeeId ?? '')) continue;
        const formIds = new Set([
            project.blueprint.id,
            ...family.flatMap(({ steps }) =>
                steps.flatMap((step) =>
                    step.setting_independent_form && step.link_blueprint ? [step.link_blueprint.id] : [],
                ),
            ),
        ]);
        const doerIds =
            project.doer_mode === 'WHITELIST'
                ? (project.doer_list ?? [])
                : assigned.filter((id) => project.doer_mode !== 'BLACKLIST' || !project.doer_list?.includes(id));
        for (const { id, name, steps } of family) {
            if (!formIds.has(id) || !steps.length) continue;
            const preview = {
                id: `${project.id}:${id}`,
                project_id: project.id,
                name: project.name,
                blueprint: { id, name },
                created_at: project.created_at,
                updated_at: project.updated_at,
                setting_internal_form_enabled:
                    project.form_settings[id]?.setting_internal_form_enabled ?? project.setting_internal_form_enabled,
                doer_ids: doerIds,
            };
            if (!presentIds.has(preview.id) && matches(preview)) updated.push(preview);
        }
    }
    const direction = order === 'OLDEST' ? 1 : -1;
    return updated.sort((a, b) => direction * (a.created_at.localeCompare(b.created_at) || a.id.localeCompare(b.id)));
}
