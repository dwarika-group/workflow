import { projectFormSearchFields, sortPipelineNames, type PipelineSearchPerson } from '@shared/pipeline-search';
import { findProjectForms } from '@shared/project-forms';
import { TIMEZONE } from 'config/env';
import { searchKeywords, matchesSearchFields } from 'utils/searchKeywords';
import type { ChainlistBlueprintData } from 'features/chainlists/shared/series/BlueprintItem.types';
import type { ChainlistProjectData } from 'features/chainlists/shared/series/ProjectItem.types';
import type { FormCard } from './FormsView.types';
import type { NameOrder } from 'utils/sortOrder';

export function previewFormCards(
    items: FormCard[],
    projects: ChainlistProjectData[],
    blueprints: ChainlistBlueprintData[],
    pending: ReadonlySet<string>,
    employeeId: string | null,
    write: boolean,
    order: NameOrder,
    query: string,
    getEmployeeById: (id: string) => PipelineSearchPerson | undefined,
): FormCard[] {
    if (!pending.size) return items;
    const blueprintsById = new Map(blueprints.map((blueprint) => [blueprint.id, blueprint]));
    const terms = searchKeywords(query);
    const matches = (card: FormCard) =>
        !terms.length ||
        matchesSearchFields(
            terms,
            projectFormSearchFields(card, blueprintsById.get(card.blueprint.id), TIMEZONE, getEmployeeById),
        );
    const available = new Set(projects.map(({ id }) => id));
    const updated = new Map(items.map((item) => [item.id, item]));
    const itemsByProject = new Map<string, FormCard[]>();
    for (const item of items) {
        if (pending.has(item.project_id) && !available.has(item.project_id)) {
            updated.delete(item.id);
            continue;
        }
        const projectItems = itemsByProject.get(item.project_id) ?? [];
        projectItems.push(item);
        itemsByProject.set(item.project_id, projectItems);
    }

    for (const project of projects) {
        const rootId = project.blueprint.id;
        const { family, forms, complete } = findProjectForms(rootId, blueprintsById);
        if (!complete) continue;
        const projectItems = itemsByProject.get(project.id) ?? [];
        const projectPending = pending.has(project.id);
        const familyPending = family.some(({ id }) => pending.has(id));
        if (!projectPending && !familyPending) continue;

        for (const item of projectItems) updated.delete(item.id);
        const assigned = [...new Set(family.flatMap(({ steps }) => steps.flatMap(({ doer_ids }) => doer_ids)))];
        if (!write && !assigned.includes(employeeId ?? '')) continue;

        const doerList = project.doer_list ?? [];
        const doerIds =
            project.doer_mode === 'WHITELIST'
                ? doerList
                : assigned.filter((id) => project.doer_mode !== 'BLACKLIST' || !doerList.includes(id));
        for (const { id, name } of forms) {
            const cardId = `${project.id}:${id}`;
            const existing = projectItems.find((item) => item.id === cardId);
            const preview = {
                id: cardId,
                project_id: project.id,
                name: project.name,
                blueprint: { id, name },
                created_at: project.created_at,
                updated_at: project.updated_at,
                setting_internal_form_enabled:
                    project.form_settings[id]?.setting_internal_form_enabled ??
                    (id === rootId && project.setting_internal_form_enabled),
                doer_ids: doerIds,
                pending: !existing || projectPending || pending.has(id),
            };
            if (matches(preview)) updated.set(cardId, preview);
        }
    }
    return sortPipelineNames([...updated.values()], order);
}
