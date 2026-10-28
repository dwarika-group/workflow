import type { Prisma } from '@prisma/client';
import { prisma } from 'config/database.config';
import { findLinkEdges } from 'modules/chainlists/timeline/timeline.model';
import {
    buildFamilyGraph,
    buildLinkGraph,
    buildReverseLinkGraph,
    findReachableIds,
} from 'modules/chainlists/timeline/timeline.reachability';

export const findAccessibleBlueprintIds = (employeeId: string): Promise<string[]> =>
    prisma.pipelineBlueprintStep
        .findMany({
            where: { doers: { some: { doer_id: employeeId } } },
            select: { blueprint_id: true },
            distinct: ['blueprint_id'],
        })
        .then((rows) => rows.map((r) => r.blueprint_id));

export const findVisibleRootBlueprintIds = async (employeeId: string): Promise<string[]> => {
    const [accessibleBlueprintIds, edges] = await Promise.all([
        findAccessibleBlueprintIds(employeeId),
        findLinkEdges(),
    ]);
    const ancestorGraph = buildReverseLinkGraph(edges);
    return [...new Set(accessibleBlueprintIds.flatMap((id) => findReachableIds(ancestorGraph, id)))];
};

export type DoerMode = 'EVERYONE' | 'WHITELIST' | 'BLACKLIST';

export const computeEffectiveDoerIds = (mode: DoerMode, list: string[], blueprintDoerIds: string[]): Set<string> => {
    if (mode === 'EVERYONE') return new Set(blueprintDoerIds);
    if (mode === 'WHITELIST') return new Set(list);
    const excluded = new Set(list);
    return new Set(blueprintDoerIds.filter((id) => !excluded.has(id)));
};

export const projectDoerAuthorizedWhere = (employeeId: string): Prisma.PipelineProjectWhereInput => ({
    OR: [
        { doer_mode: 'EVERYONE' },
        { doer_mode: 'WHITELIST', doer_list: { some: { doer_id: employeeId } } },
        { doer_mode: 'BLACKLIST', doer_list: { none: { doer_id: employeeId } } },
    ],
});

export const projectDoerListWhere = async (employeeId: string): Promise<Prisma.PipelineProjectWhereInput> => {
    const visibleRootBlueprintIds = await findVisibleRootBlueprintIds(employeeId);
    return {
        OR: [
            { doer_mode: 'EVERYONE', blueprint_id: { in: visibleRootBlueprintIds } },
            { doer_mode: 'WHITELIST', doer_list: { some: { doer_id: employeeId } } },
            {
                doer_mode: 'BLACKLIST',
                doer_list: { none: { doer_id: employeeId } },
                blueprint_id: { in: visibleRootBlueprintIds },
            },
        ],
    };
};

export const findBlueprintDoerIds = async (rootBlueprintId: string): Promise<string[]> => {
    const edges = await findLinkEdges();
    const familyBlueprintIds = findReachableIds(buildLinkGraph(edges), rootBlueprintId);
    return prisma.pipelineBlueprintStepDoer
        .findMany({
            where: { step: { blueprint_id: { in: familyBlueprintIds } } },
            select: { doer_id: true },
            distinct: ['doer_id'],
        })
        .then((rows) => rows.map((r) => r.doer_id));
};

export const findFamilyDoerIds = async (blueprintId: string): Promise<string[]> => {
    const edges = await findLinkEdges();
    const familyBlueprintIds = findReachableIds(buildFamilyGraph(edges), blueprintId);
    return prisma.pipelineBlueprintStepDoer
        .findMany({
            where: { step: { blueprint_id: { in: familyBlueprintIds } } },
            select: { doer_id: true },
            distinct: ['doer_id'],
        })
        .then((rows) => rows.map((r) => r.doer_id));
};

export const findChainlistsWriteEmployeeIds = (): Promise<string[]> =>
    prisma.employeePermission
        .findMany({
            where: { name: 'CHAINLISTS', status: 'WRITE' },
            select: { employee_id: true },
        })
        .then((rows) => rows.map((r) => r.employee_id));
