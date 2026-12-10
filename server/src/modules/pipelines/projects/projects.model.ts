import type { Prisma } from '@prisma/client';
import { prisma } from 'config/database.config';
import { PROJECT_SELECT } from './projects.constants';

export type ProjectRow = Prisma.PipelineProjectGetPayload<{ select: typeof PROJECT_SELECT }>;

export const findAccessibleBlueprintIds = (employeeId: string): Promise<string[]> =>
    prisma.pipelineBlueprintStep
        .findMany({
            where: { doers: { some: { doer_id: employeeId } } },
            select: { blueprint_id: true },
            distinct: ['blueprint_id'],
        })
        .then((rows) => rows.map((r) => r.blueprint_id));

export const findProjects = (where: Prisma.PipelineProjectWhereInput, order: string): Promise<ProjectRow[]> =>
    prisma.pipelineProject.findMany({
        where,
        select: PROJECT_SELECT,
        orderBy: { created_at: order === 'OLDEST' ? 'asc' : 'desc' },
    });

export const findProjectsByIds = (ids: string[]): Promise<ProjectRow[]> =>
    prisma.pipelineProject.findMany({
        where: { id: { in: ids } },
        select: PROJECT_SELECT,
    });

export const findProjectForUpdateCheck = (id: string) =>
    prisma.pipelineProject.findUnique({
        where: { id },
        select: {
            id: true,
            blueprint_id: true,
            doer_mode: true,
            doer_list: { select: { doer_id: true } },
        },
    });

export const countProjectsByBlueprint = (blueprintId: string): Promise<number> =>
    prisma.pipelineProject.count({
        where: { blueprint_id: blueprintId },
    });

export const findTaskIdsByProject = (projectId: string): Promise<string[]> =>
    prisma.chainlistRowTask
        .findMany({ where: { project_id: projectId }, select: { id: true } })
        .then((rows) => rows.map((r) => r.id));

export const findBlueprintsLinkStatus = (ids: string[]) =>
    prisma.pipelineBlueprint.findMany({
        where: { id: { in: ids } },
        select: { id: true, linked_by_steps: { select: { id: true }, take: 1 } },
    });

export const createProjectsTx = (items: Prisma.PipelineProjectUncheckedCreateInput[]): Promise<ProjectRow[]> =>
    prisma.$transaction(items.map((data) => prisma.pipelineProject.create({ data, select: PROJECT_SELECT })));

export const updateProjectRow = (id: string, data: Prisma.PipelineProjectUpdateInput): Promise<ProjectRow> =>
    prisma.pipelineProject.update({
        where: { id },
        data,
        select: PROJECT_SELECT,
    });

type Client = Prisma.TransactionClient | typeof prisma;

export const deleteProjectRow = (id: string, client: Client = prisma) =>
    client.pipelineProject.delete({ where: { id } });

export const findProjectFilesForDelete = (projectId: string, client: Client = prisma) =>
    client.chainlistRow.findMany({
        where: { project_id: projectId },
        select: {
            id: true,
            blueprint_id: true,
            form_data: true,
            tasks: { select: { id: true, attachments: true, doer_id: true, step_id: true, planned_at: true } },
        },
    });
