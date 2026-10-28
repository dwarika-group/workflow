import type { Prisma } from '@prisma/client';
import { prisma } from 'config/database.config';
import { withBlueprintStepSettings } from 'util/settings.util';
import { REPEATING_SELECT, SPAWN_STEP_SELECT } from './repeating.constants';

export type RepeatingRow = Prisma.PipelineRepeatingGetPayload<{ select: typeof REPEATING_SELECT }>;

export const findProjectForRepeating = (id: string) =>
    prisma.pipelineProject.findUnique({
        where: { id },
        select: { id: true, name: true, start_number: true, blueprint_id: true },
    });

export const findBlueprintStepsForSpawn = (id: string) =>
    prisma.pipelineBlueprint
        .findUnique({
            where: { id },
            select: { id: true, name: true, steps: { select: SPAWN_STEP_SELECT, orderBy: { position: 'asc' } } },
        })
        .then((blueprint) => blueprint && withBlueprintStepSettings(blueprint));

export const countRepeating = (projectId: string, frequency: RepeatingRow['frequency']): Promise<number> =>
    prisma.pipelineRepeating.count({
        where: { project_id: projectId, frequency },
    });

export const createRepeating = (data: Prisma.PipelineRepeatingUncheckedCreateInput): Promise<RepeatingRow> =>
    prisma.pipelineRepeating.create({
        data,
        select: REPEATING_SELECT,
    });

export const findRepeating = (where: Prisma.PipelineRepeatingWhereInput = {}): Promise<RepeatingRow[]> =>
    prisma.pipelineRepeating.findMany({
        where,
        select: REPEATING_SELECT,
        orderBy: { created_at: 'desc' },
    });

export const findRepeatingForSearch = (
    where: Prisma.PipelineRepeatingWhereInput,
    order: string,
): Promise<RepeatingRow[]> =>
    prisma.pipelineRepeating.findMany({
        where,
        select: REPEATING_SELECT,
        orderBy: { created_at: order === 'OLDEST' ? 'asc' : 'desc' },
    });

export const findRepeatingForDiscontinue = (id: string) =>
    prisma.pipelineRepeating.findUnique({
        where: { id },
        select: { id: true },
    });

export const findRepeatingByProjectId = (projectId: string): Promise<RepeatingRow[]> =>
    prisma.pipelineRepeating.findMany({
        where: { project_id: projectId },
        select: REPEATING_SELECT,
    });

export const deleteRepeating = (id: string) => prisma.pipelineRepeating.delete({ where: { id } });

export const touchRepeating = (id: string) => prisma.pipelineRepeating.update({ where: { id }, data: {} });

export const findDueRepeating = () =>
    prisma.pipelineRepeating
        .findMany({
            select: {
                id: true,
                blueprint_id: true,
                project_id: true,
                name: true,
                frequency: true,
                starts_at: true,
                updated_at: true,
                project: { select: { id: true, name: true, start_number: true } },
                blueprint: {
                    select: {
                        name: true,
                        steps: { select: SPAWN_STEP_SELECT, orderBy: { position: 'asc' } },
                    },
                },
            },
        })
        .then((rules) => rules.map((rule) => ({ ...rule, blueprint: withBlueprintStepSettings(rule.blueprint) })));
