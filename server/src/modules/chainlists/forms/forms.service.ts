import { findProjectForms } from 'util/projectForms';
import { computeEffectiveDoerIds } from 'modules/chainlists/chainlists.model';
import { readCached } from 'util/cacheBuild.util';
import { searchKeywords } from 'util/searchMatch';
import { paginatePipelineRows, type PipelineOrder } from 'modules/pipelines/pipelines.list';
import { findFormCardSearchIds } from 'modules/pipelines/pipelines.search';
import { findFormProjects, loadFormBlueprints } from './forms.model';
import { shapeFormCard } from './forms.view';
import { FORMS_LIST_KEY, FORMS_SEARCH_KEY } from './forms.constants';

type FormCard = ReturnType<typeof shapeFormCard>;
const loadForms = (employeeId: string, isWrite: boolean): Promise<FormCard[]> =>
    readCached(FORMS_LIST_KEY(isWrite, employeeId), async () => {
        const [projects, blueprints] = await Promise.all([findFormProjects(employeeId, isWrite), loadFormBlueprints()]);
        const cards = projects.flatMap((project) => {
            const { family, forms } = findProjectForms(project.blueprint_id, blueprints);
            const assigned = new Set(family.flatMap(({ steps }) => steps.flatMap(({ doer_ids }) => doer_ids)));
            if (!isWrite && !assigned.has(employeeId)) return [];
            const allowed = computeEffectiveDoerIds(
                project.doer_mode,
                project.doer_list.map(({ doer_id }) => doer_id),
                [...assigned],
            );
            return forms.map((blueprint) => shapeFormCard(project, blueprint, [...allowed]));
        });
        return cards;
    });

export const listForms = async (employeeId: string, isWrite: boolean, page: number, order: PipelineOrder) =>
    paginatePipelineRows(await loadForms(employeeId, isWrite), page, order, true);

export const searchForms = async (
    employeeId: string,
    isWrite: boolean,
    q: string,
    page: number,
    order: PipelineOrder,
) => {
    const terms = searchKeywords(q);
    if (!terms.length) return paginatePipelineRows<FormCard>([], page, order, true);
    const rows = await readCached(FORMS_SEARCH_KEY(isWrite, employeeId, terms), async () => {
        const cards = await loadForms(employeeId, isWrite);
        const matchedIds = await findFormCardSearchIds(cards, terms);
        return cards.filter(({ id }) => matchedIds.has(id));
    });
    return paginatePipelineRows(rows, page, order, true);
};
