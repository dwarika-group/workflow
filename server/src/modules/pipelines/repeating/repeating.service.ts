import { buildYearWhere, matchesAny } from 'util/search.util';
import { EMPTY_PAGE, paginateRows } from 'util/list.util';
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
    findRepeatingForSearch,
    touchRepeating,
} from './repeating.model';
import { shapeRepeating } from './repeating.view';
import { findAccessibleBlueprintIds } from 'modules/pipelines/projects/projects.model';

export const fetchRepeating = async (
    page: number = 1,
    isWrite: boolean = true,
    employeeId: string | null = null,
): Promise<RepeatingListResult> => {
    if (!isWrite) {
        const allowedIds = await findAccessibleBlueprintIds(employeeId!);
        if (allowedIds.length === 0) return { repeating: [], pagination: EMPTY_PAGE };

        const rows = await findRepeating({ blueprint_id: { in: allowedIds } });
        const { items, pagination } = paginateRows(rows, page, shapeRepeating);
        return { repeating: items, pagination };
    }

    const rows = await findRepeating();
    const { items, pagination } = paginateRows(rows, page, shapeRepeating);
    return { repeating: items, pagination };
};

export const verifyRepeatingLimit = async (
    projectId: string,
    frequency: RepeatingRow['frequency'],
): Promise<RepeatingLimitResult> => {
    const count = await countRepeating(projectId, frequency);
    return { limit_reached: count >= 1 };
};

const matchesRepeatingTerm = (r: ReturnType<typeof shapeRepeating>, term: string): boolean =>
    matchesAny(term, r.name, r.blueprint?.name, r.project?.name);

export const queryRepeating = async (
    q: string,
    page: number = 1,
    order: string = 'NEWEST',
    year: number | null = null,
    isWrite: boolean = true,
    employeeId: string | null = null,
): Promise<RepeatingListResult> => {
    const term = q.trim().toLowerCase();
    if (!term) return { repeating: [], pagination: EMPTY_PAGE };

    const allowedIds = isWrite ? null : await findAccessibleBlueprintIds(employeeId!);
    if (allowedIds?.length === 0) return { repeating: [], pagination: EMPTY_PAGE };

    const where = {
        ...buildYearWhere(year, 'starts_at'),
        ...(allowedIds ? { blueprint_id: { in: allowedIds } } : {}),
    };
    const all = await findRepeatingForSearch(where, order);
    const matched = all.filter((r) => matchesRepeatingTerm(shapeRepeating(r), term));
    const { items, pagination } = paginateRows(matched, page, shapeRepeating);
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
