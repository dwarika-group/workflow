import { BLUEPRINTS_LIST_REVISION_KEY } from 'modules/pipelines/blueprints/blueprints.constants';
import { redisRecord } from 'config/redisRecord.config';
import { redis, jitter, singleFlight, getCacheRevision, REDIS_TTL } from 'config/cache.config';
import { repeatingPipelineSearchFields } from 'util/pipelineSearch';
import { TIMEZONE } from 'util/timezone.util';
import { paginatePipelineRows, searchPipelineRows, type PipelineOrder } from 'modules/pipelines/pipelines.list';
import { spawnRow, shapeNewRow } from 'modules/chainlists/timeline/timeline.service';
import { refreshPublicForms } from 'modules/chainlists/chainlists.service';
import { err } from 'util/errors.util';
import { getDueDates } from 'util/repeating.util';
import logger from 'util/logger.util';
import type { RepeatingRow } from './repeating.model';
import type {
    RepeatingCreateBody,
    RepeatingListResult,
    RepeatingLimitResult,
    CreateRepeatingResult,
    ShapedRepeating,
} from './repeating.types';
import {
    countRepeating,
    createRepeating,
    deleteRepeating,
    findBlueprintStepsForSpawn,
    findDueRepeating,
    findProjectForRepeating,
    findRepeating,
    findRepeatingForDiscontinue,
    touchRepeating,
} from './repeating.model';
import { shapeRepeating } from './repeating.view';
import { listBlueprintOptions } from 'modules/pipelines/blueprints/blueprints.service';
import { REPEATING_LIST_KEY, REPEATING_LIST_REVISION_KEY } from './repeating.constants';

const loadRepeating = async (): Promise<ShapedRepeating[]> => {
    const revision = await getCacheRevision(REPEATING_LIST_REVISION_KEY);
    const blueprintRevision = await getCacheRevision(BLUEPRINTS_LIST_REVISION_KEY);
    const key = `${REPEATING_LIST_KEY}:${revision}:${blueprintRevision}`;
    const cached = await redisRecord.get(key);
    if (cached) return JSON.parse(cached) as ShapedRepeating[];

    return singleFlight(key, async () => {
        const repeating = (await findRepeating()).map(shapeRepeating);
        await redisRecord.set(key, repeating, jitter(REDIS_TTL));
        return repeating;
    });
};

const visibleRepeating = async (isWrite: boolean, employeeId: string | null): Promise<ShapedRepeating[]> => {
    if (isWrite) return loadRepeating();
    const { blueprints } = await listBlueprintOptions(false, employeeId!);
    const allowedIds = new Set(blueprints.map(({ id }) => id));
    if (allowedIds.size === 0) return [];
    return (await loadRepeating()).filter(({ blueprint }) => allowedIds.has(blueprint.id));
};

export const fetchRepeating = async (
    page: number = 1,
    isWrite: boolean = true,
    employeeId: string | null = null,
    order: PipelineOrder = 'NEWEST',
): Promise<RepeatingListResult> => {
    const rows = await visibleRepeating(isWrite, employeeId);
    const { items, pagination } = paginatePipelineRows(rows, page, order);
    return { repeating: items, pagination };
};

export const verifyRepeatingLimit = async (
    projectId: string,
    frequency: RepeatingRow['frequency'],
): Promise<RepeatingLimitResult> => {
    const repeating = await loadRepeating();
    return { limit_reached: repeating.some((row) => row.project.id === projectId && row.frequency === frequency) };
};

export const queryRepeating = async (
    q: string,
    page: number,
    order: PipelineOrder,
    isWrite: boolean,
    employeeId: string | null,
): Promise<RepeatingListResult> => {
    const { items, pagination } = await searchPipelineRows({
        revisionKeys: [REPEATING_LIST_REVISION_KEY, BLUEPRINTS_LIST_REVISION_KEY],
        isWrite,
        employeeId,
        q,
        order,
        page,
        load: () => visibleRepeating(isWrite, employeeId),
        ids: (row) => row.doer_ids,
        fields: (row, person) => repeatingPipelineSearchFields(row, TIMEZONE, person),
    });
    return { repeating: items, pagination };
};

export const scheduleRepeating = async ({
    project_id,
    name,
    frequency,
    starts_at,
}: RepeatingCreateBody): Promise<CreateRepeatingResult> => {
    const base = await findProjectForRepeating(project_id);
    if (!base) throw err('Project could not be found.', 404);
    const blueprint_id = base.blueprint_id;

    const blueprint = await findBlueprintStepsForSpawn(blueprint_id);
    if (!blueprint) throw err('Project could not be found.', 404);
    if (blueprint.steps.length === 0) throw err('Blueprint has no steps.', 409);

    const project = {
        id: base.id,
        name: base.name,
        start_number: base.start_number,
        blueprint_id,
        blueprint: { name: blueprint.name, steps: blueprint.steps },
    };

    const count = await countRepeating(project_id, frequency);
    if (count >= 1) {
        throw err(`Already has a ${frequency.toLowerCase()} chaintask.`, 422);
    }

    const repeating = await createRepeating({ blueprint_id, project_id, name, frequency, starts_at });
    await redis.del(REPEATING_LIST_REVISION_KEY);

    const dueDates = getDueDates(repeating.starts_at, repeating.frequency, null, { preserveTime: true });
    const rowEvents = [];
    const newRowEvents = [];
    for (const dueDate of dueDates) {
        const spawned = await spawnRow(project, {
            repeatingName: repeating.name,
            repeatingFrequency: repeating.frequency,
            baseTime: dueDate,
        });
        rowEvents.push(shapeNewRow({ project_id, row: spawned.row }));
        newRowEvents.push(...spawned.newRows.map(shapeNewRow));
    }
    if (dueDates.length > 0) await touchRepeating(repeating.id);
    if (dueDates.length > 0) await refreshPublicForms({ projectIds: [project_id] });

    return { repeating: shapeRepeating(repeating), rowEvents, newRowEvents };
};

export const endRepeating = async (id: string): Promise<void> => {
    const repeating = await findRepeatingForDiscontinue(id);
    if (!repeating) throw err('Repeating chaintask not found.', 404);
    await deleteRepeating(id);
    await redis.del(REPEATING_LIST_REVISION_KEY);
};

export const spawnDueRepeating = async () => {
    const rules = await findDueRepeating();
    const results = [];
    const spawnedProjectIds = new Set<string>();
    for (const rule of rules) {
        try {
            const dueDates = getDueDates(rule.starts_at, rule.frequency, rule.updated_at, { preserveTime: true });
            if (dueDates.length === 0) continue;

            const project = {
                id: rule.project.id,
                name: rule.project.name,
                start_number: rule.project.start_number,
                blueprint_id: rule.blueprint_id,
                blueprint: { name: rule.blueprint.name, steps: rule.blueprint.steps },
            };

            for (const dueDate of dueDates) {
                const spawned = await spawnRow(project, {
                    repeatingName: rule.name,
                    repeatingFrequency: rule.frequency,
                    baseTime: dueDate,
                });
                results.push(shapeNewRow({ project_id: rule.project_id, row: spawned.row }));
                results.push(...spawned.newRows.map(shapeNewRow));
            }
            await touchRepeating(rule.id);
            spawnedProjectIds.add(rule.project_id);
        } catch (e) {
            logger.error(`[PipelinesJob] Failed to spawn for repeating rule ${rule.id}: ${(e as Error).message}`);
        }
    }
    if (spawnedProjectIds.size > 0) await refreshPublicForms({ projectIds: [...spawnedProjectIds] });
    return results;
};
