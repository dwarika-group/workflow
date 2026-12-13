import { emitToUsers } from 'core/emitter';
import { getIo } from 'core/socket';
import logger from 'util/logger.util';
import { singleFlight } from 'config/cache.config';
import { prisma } from 'config/database.config';
import { computeEffectiveDoerIds, findBlueprintDoerIds } from './chainlists.model';
import { findProjectBase } from 'modules/chainlists/timeline/timeline.model';

const projectRecipients = (projectId: string) =>
    singleFlight(`chainlists:socket-audience:${projectId}`, async () => {
        const project = await findProjectBase(projectId);
        if (!project) return [];
        const doerIds = await findBlueprintDoerIds(project.blueprint_id);
        const list = project.doer_list.map(({ doer_id }) => doer_id);
        const readers = [...computeEffectiveDoerIds(project.doer_mode, list, doerIds)];
        const permissions = await prisma.employeePermission.findMany({
            where: {
                name: 'CHAINLISTS',
                employee: { deleted_at: null },
                OR: [
                    { employee_id: { in: readers } },
                    {
                        status: 'WRITE',
                        ...(project.doer_mode === 'WHITELIST' && { employee_id: { in: list } }),
                        ...(project.doer_mode === 'BLACKLIST' && { employee_id: { notIn: list } }),
                    },
                ],
            },
            select: { employee_id: true },
        });
        return permissions.map(({ employee_id }) => employee_id);
    });

export async function emitChainlistProjectEvent(projectId: string, event: string, payload: unknown): Promise<void> {
    if (!getIo()) return;
    try {
        emitToUsers(await projectRecipients(projectId), event, payload);
    } catch (error) {
        logger.warn(`[Chainlists] Could not broadcast ${event}: ${(error as Error).message}`);
    }
}

export async function emitWorkspaceTaskEvent(
    projectId: string,
    candidates: string[],
    event: string,
    payload: unknown,
): Promise<void> {
    if (!getIo() || candidates.length === 0) return;
    const ids = [...new Set(candidates)];
    const project = await findProjectBase(projectId);
    if (!project) return;
    const permissions = await prisma.employeePermission.findMany({
        where: {
            name: 'CHAINLISTS',
            employee_id: { in: ids },
            employee: { deleted_at: null },
        },
        select: { employee_id: true },
    });
    const permitted = permissions.map(({ employee_id }) => employee_id);
    const eligible = [
        ...computeEffectiveDoerIds(
            project.doer_mode,
            project.doer_list.map(({ doer_id }) => doer_id).filter((id) => permitted.includes(id)),
            permitted,
        ),
    ];
    emitToUsers(eligible, event, payload);
}
