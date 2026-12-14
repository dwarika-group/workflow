import { findProjectForms } from 'util/projectForms';
import { computeEffectiveDoerIds } from 'modules/chainlists/chainlists.model';
import { getCacheRevision, jitter, REDIS_TTL, singleFlight } from 'config/cache.config';
import { redisRecord } from 'config/redisRecord.config';
import { TIMELINE_BLUEPRINT_REVISION_KEY } from 'modules/chainlists/timeline/timeline.constants';
import { PROJECT_LIST_REVISION_KEY } from 'modules/pipelines/projects/projects.constants';
import { paginatePipelineRows, searchPipelineRows, type PipelineOrder } from 'modules/pipelines/pipelines.list';
import { projectFormSearchFields } from 'util/pipelineSearch';
import type { FormField } from 'modules/chainlists/timeline/timeline.types';
import { TIMEZONE } from 'util/timezone.util';
import { findFormProjects, loadFormBlueprints } from './forms.model';
import { shapeFormCard } from './forms.view';

type FormCard = ReturnType<typeof shapeFormCard>;
const revisionKeys = [PROJECT_LIST_REVISION_KEY, TIMELINE_BLUEPRINT_REVISION_KEY];

const loadForms = async (employeeId: string, isWrite: boolean) => {
    const revisions = await Promise.all(revisionKeys.map((key) => getCacheRevision(key)));
    const key = `chainlists:forms:list:access:${isWrite ? 'write' : 'read'}:${employeeId}:${revisions.join(':')}`;
    const cached = await redisRecord.get(key);
    if (cached) return JSON.parse(cached) as FormCard[];
    return singleFlight(key, async () => {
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
        await redisRecord.set(key, cards, jitter(REDIS_TTL));
        return cards;
    });
};

export const listForms = async (employeeId: string, isWrite: boolean, page: number, order: PipelineOrder) =>
    paginatePipelineRows(await loadForms(employeeId, isWrite), page, order, true);

export const searchForms = (employeeId: string, isWrite: boolean, q: string, page: number, order: PipelineOrder) => {
    let definitions: Awaited<ReturnType<typeof loadFormBlueprints>>;
    return searchPipelineRows({
        byName: true,
        revisionKeys,
        employeeId,
        isWrite,
        q,
        page,
        order,
        load: async () => {
            const [cards, blueprints] = await Promise.all([loadForms(employeeId, isWrite), loadFormBlueprints()]);
            definitions = blueprints;
            return cards;
        },
        ids: (row) => row.doer_ids,
        fields: (row, person) => {
            const blueprint = definitions.get(row.blueprint.id);
            const schema = (Array.isArray(blueprint?.form) ? blueprint.form : []) as unknown as FormField[];
            return projectFormSearchFields(
                row,
                blueprint && { steps: blueprint.steps, form: schema },
                TIMEZONE,
                person,
            );
        },
        cacheNamespace: 'chainlists:forms:access',
        scopeByEmployee: true,
    });
};
