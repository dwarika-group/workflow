import { findRepeatingSearchIds } from 'modules/pipelines/pipelines.search';
import {
    invalidatePipelineCaches,
    listPipelineRows,
    searchPipelineRows,
    type PipelineTimeOrder,
} from 'modules/pipelines/pipelines.list';
import { spawnRow, shapeNewRow } from 'modules/chainlists/timeline/timeline.service';
import { refreshPublicForms } from 'modules/chainlists/chainlists.service';
import { err } from 'util/errors.util';
import { getDueDates } from 'util/repeating.util';
import { REPEATING_MAX } from 'config/env.config';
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
    findRepeatingByIds,
    findRepeatingForDiscontinue,
    touchRepeating,
} from './repeating.model';
import { shapeRepeating } from './repeating.view';
import { canReadPipelineRecord } from '../pipelines.access';

const repeatingSource = (isWrite: boolean, employeeId: string | null) => ({
    submodule: 'repeating' as const,
    load: async (): Promise<ShapedRepeating[]> =>
        (await findRepeating())
            .map(shapeRepeating)
            .filter((row) => canReadPipelineRecord(isWrite, employeeId, row.doer_ids)),
    loadByIds: async (ids: string[]): Promise<ShapedRepeating[]> => (await findRepeatingByIds(ids)).map(shapeRepeating),
});

export const fetchRepeating = async (
    page: number = 1,
    isWrite: boolean = true,
    employeeId: string | null = null,
    order: PipelineTimeOrder = 'NEW',
): Promise<RepeatingListResult> => {
    const { items, pagination } = await listPipelineRows(repeatingSource(isWrite, employeeId), {
        isWrite,
        employeeId,
        page,
        order,
    });
    return { repeating: items, pagination };
};

export const verifyRepeatingLimit = async (
    projectId: string,
    frequency: RepeatingRow['frequency'],
): Promise<RepeatingLimitResult> => {
    return { limit_reached: (await countRepeating(projectId, frequency)) >= REPEATING_MAX };
};

export const queryRepeating = async (
    q: string,
    page: number,
    order: PipelineTimeOrder,
    isWrite: boolean,
    employeeId: string | null,
): Promise<RepeatingListResult> => {
    const { items, pagination } = await searchPipelineRows(
        repeatingSource(isWrite, employeeId),
        { isWrite, employeeId, page, order },
        q,
        (rows, terms) =>
            findRepeatingSearchIds(
                rows.map(({ id }) => id),
                terms,
            ),
    );
    return { repeating: items, pagination };
};

export const scheduleRepeating = async ({
    project_id,
    name,
    frequency,
    starts_at,
}: RepeatingCreateBody): Promise<CreateRepeatingResult> => {
    const base = await findProjectForRepeating(project_id);
    if (!base) throw err('Project no longer exists.', 404);
    const blueprint_id = base.blueprint_id;

    const blueprint = await findBlueprintStepsForSpawn(blueprint_id);
    if (!blueprint) throw err('Blueprint no longer exists.', 404);
    if (blueprint.steps.length === 0) throw err('Blueprint has no steps.', 409);

    const project = {
        id: base.id,
        name: base.name,
        start_number: base.start_number,
        blueprint_id,
        blueprint: { name: blueprint.name, steps: blueprint.steps },
    };

    const count = await countRepeating(project_id, frequency);
    if (count >= REPEATING_MAX) throw err('Repeating chaintask limit reached.', 409);

    const repeating = await createRepeating({ blueprint_id, project_id, name, frequency, starts_at });
    await invalidatePipelineCaches('repeating', []);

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

export const endRepeating = async (id: string): Promise<ShapedRepeating | null> => {
    const repeating = await findRepeatingForDiscontinue(id);
    if (!repeating || (await deleteRepeating(id)).count === 0) return null;
    await invalidatePipelineCaches('repeating', [id]);
    return shapeRepeating(repeating);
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
