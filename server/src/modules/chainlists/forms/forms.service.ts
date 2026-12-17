import { findProjectForms } from 'util/projectForms';
import { computeEffectiveDoerIds } from 'modules/chainlists/chainlists.model';
import { searchKeywords } from 'util/searchMatch';
import { cacheAsideList, EMPTY_PAGE } from 'util/list.util';
import { sortPipelineNames } from 'util/pipelineSearch';
import { type PipelineOrder } from 'modules/pipelines/pipelines.list';
import { findFormCardSearchIds } from 'modules/pipelines/pipelines.search';
import { findProjectsByIds, type ProjectRow } from 'modules/pipelines/projects/projects.model';
import { findFormProjects, loadFormBlueprints } from './forms.model';
import { shapeFormCard } from './forms.view';
import { FORMS_ITEM_KEY, FORMS_LIST_KEY, FORMS_SEARCH_KEY } from './forms.constants';

type FormCard = ReturnType<typeof shapeFormCard>;

const buildCards = async (projects: ProjectRow[], visibleTo?: string) => {
    const blueprints = await loadFormBlueprints();
    return projects.flatMap((project) => {
        const { family, forms } = findProjectForms(project.blueprint_id, blueprints);
        const assigned = new Set(family.flatMap(({ steps }) => steps.flatMap(({ doer_ids }) => doer_ids)));
        if (visibleTo && !assigned.has(visibleTo)) return [];
        const allowed = computeEffectiveDoerIds(
            project.doer_mode,
            project.doer_list.map(({ doer_id }) => doer_id),
            [...assigned],
        );
        return forms.map((blueprint) => shapeFormCard(project, blueprint, [...allowed]));
    });
};

const loadForms = async (employeeId: string, isWrite: boolean): Promise<FormCard[]> =>
    buildCards(await findFormProjects(employeeId, isWrite), isWrite ? undefined : employeeId);

const loadCardsByIds = async (ids: string[]): Promise<FormCard[]> => {
    const wanted = new Set(ids);
    const projectIds = [...new Set(ids.map((id) => id.split(':')[0]!))];
    return (await buildCards(await findProjectsByIds(projectIds))).filter(({ id }) => wanted.has(id));
};

const readCards = async (idsKey: string, page: number, rebuild: () => Promise<FormCard[]>) => {
    const { items, pagination } = await cacheAsideList<FormCard, FormCard>({
        idsKey,
        itemKey: FORMS_ITEM_KEY,
        page,
        rebuild: async () => {
            const rows = await rebuild();
            return { ids: rows.map(({ id }) => id), rows };
        },
        fetchMissing: loadCardsByIds,
        shape: (card) => card,
    });
    return { items, pagination };
};

export const listForms = (employeeId: string, isWrite: boolean, page: number, order: PipelineOrder) =>
    readCards(FORMS_LIST_KEY(isWrite, employeeId, order), page, async () =>
        sortPipelineNames(await loadForms(employeeId, isWrite), order),
    );

export const searchForms = async (
    employeeId: string,
    isWrite: boolean,
    q: string,
    page: number,
    order: PipelineOrder,
) => {
    const terms = searchKeywords(q);
    if (!terms.length) return { items: [] as FormCard[], pagination: EMPTY_PAGE };
    return readCards(FORMS_SEARCH_KEY(isWrite, employeeId, order, terms), page, async () => {
        const cards = await loadForms(employeeId, isWrite);
        const matchedIds = await findFormCardSearchIds(cards, terms);
        return sortPipelineNames(
            cards.filter(({ id }) => matchedIds.has(id)),
            order,
        );
    });
};
