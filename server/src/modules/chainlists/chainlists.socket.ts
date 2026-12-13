import { emitToUsers } from 'core/emitter';
import { getIo } from 'core/socket';
import logger from 'util/logger.util';
import { singleFlight } from 'config/cache.config';
import { prisma } from 'config/database.config';
import { findBlueprintDoerIds, projectAccessAllows } from './chainlists.model';
import { findProjectBase } from 'modules/chainlists/timeline/timeline.model';

export const chainlistProjectRecipients = (projectId: string, requireFamilyDoer = false) =>
    singleFlight(`chainlists:socket-audience:${projectId}:${requireFamilyDoer}`, async () => {
        const project = await findProjectBase(projectId);
        if (!project) return [];
        const doerIds = await findBlueprintDoerIds(project.blueprint_id);
        const list = new Set(project.doer_list.map(({ doer_id }) => doer_id));
        const family = new Set(doerIds);
        const permissions = await prisma.employeePermission.findMany({
            where: {
                name: 'CHAINLISTS',
                employee: { deleted_at: null },
                ...(project.doer_mode === 'WHITELIST'
                    ? { employee_id: { in: [...list] } }
                    : { OR: [{ status: 'WRITE' }, { employee_id: { in: doerIds } }] }),
            },
            select: { employee_id: true, status: true },
        });
        return permissions.flatMap(({ employee_id, status }) => {
            const isFamilyDoer = family.has(employee_id);
            if (requireFamilyDoer && status === 'READ' && !isFamilyDoer) return [];
            return projectAccessAllows(status === 'WRITE', project.doer_mode, list.has(employee_id), isFamilyDoer)
                ? [employee_id]
                : [];
        });
    });

export async function emitChainlistProjectEvent(projectId: string, event: string, payload: unknown): Promise<void> {
    if (!getIo()) return;
    try {
        emitToUsers(await chainlistProjectRecipients(projectId), event, payload);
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
    const list = new Set(project.doer_list.map(({ doer_id }) => doer_id));
    const eligible = permissions
        .map(({ employee_id }) => employee_id)
        .filter((id) => projectAccessAllows(true, project.doer_mode, list.has(id), true));
    emitToUsers(eligible, event, payload);
}
