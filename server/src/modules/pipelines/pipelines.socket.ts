import { prisma } from 'config/database.config';
import { emitToUser, emitToUsers } from 'core/emitter';
import { FORM_CHANGE_EVENT } from 'core/socket';
import { chainlistProjectRecipients } from 'modules/chainlists/chainlists.socket';
import { findLinkEdges } from 'modules/chainlists/timeline/timeline.model';
import { buildReverseLinkGraph, findReachableIds } from 'modules/chainlists/timeline/timeline.reachability';
import { canReadPipelineRecord } from './pipelines.access';
import type { AddStepTaskItem, ShapedBlueprint } from './blueprints/blueprints.types';
import type { ShapedRepeating } from './repeating/repeating.types';

export async function pipelineRecipients(doerIds: string[]): Promise<string[]> {
    const permissions = await prisma.employeePermission.findMany({
        where: {
            name: 'PIPELINES',
            employee: { deleted_at: null },
        },
        select: { employee_id: true, status: true },
    });
    return permissions.flatMap(({ employee_id, status }) =>
        canReadPipelineRecord(status === 'WRITE', employee_id, doerIds) ? [employee_id] : [],
    );
}

export async function blueprintAudience(blueprintId: string) {
    const [edges, doers] = await Promise.all([
        findLinkEdges(),
        prisma.pipelineBlueprintStepDoer.findMany({
            where: { step: { blueprint_id: blueprintId } },
            distinct: ['doer_id'],
            select: { doer_id: true },
        }),
    ]);
    const rootIds = findReachableIds(buildReverseLinkGraph(edges), blueprintId);
    const [pipeline, projects] = await Promise.all([
        pipelineRecipients(doers.map(({ doer_id }) => doer_id)),
        prisma.pipelineProject.findMany({ where: { blueprint_id: { in: rootIds } }, select: { id: true } }),
    ]);
    const projectRecipients = await Promise.all(
        projects.map(async ({ id }) => [id, await chainlistProjectRecipients(id, true)] as const),
    );
    return { pipeline, projects: new Map(projectRecipients) };
}

type BlueprintAudience = Awaited<ReturnType<typeof blueprintAudience>>;
const blueprintRecipients = (audience: BlueprintAudience) => [
    ...new Set([...audience.pipeline, ...[...audience.projects.values()].flat()]),
];

export async function emitBlueprintEvent(blueprintId: string, event: string, data: unknown) {
    emitToUsers(blueprintRecipients(await blueprintAudience(blueprintId)), event, data);
}

export const emitBlueprintSchema = (blueprint: ShapedBlueprint) =>
    emitBlueprintEvent(blueprint.id, FORM_CHANGE_EVENT, { kind: 'schema', blueprint });

export function emitBlueprintRemoval(id: string, audience: BlueprintAudience) {
    emitToUsers(blueprintRecipients(audience), 'pipelines:blueprint:remove', { id });
}

export async function emitBlueprintStepChange(
    blueprintId: string,
    event: string,
    data: Record<string, unknown>,
    previous?: BlueprintAudience,
    tasks?: AddStepTaskItem[],
) {
    const current = await blueprintAudience(blueprintId);
    const recipients = blueprintRecipients(current);
    if (tasks) {
        const byProject = new Map<string, AddStepTaskItem[]>();
        for (const task of tasks) {
            const rows = byProject.get(task.project_id) ?? [];
            rows.push(task);
            byProject.set(task.project_id, rows);
        }
        const tasksByRecipient = new Map<string, AddStepTaskItem[]>();
        await Promise.all(
            [...byProject].map(async ([projectId, projectTasks]) => {
                const users = await chainlistProjectRecipients(projectId, true);
                for (const user of users) {
                    const allowed = tasksByRecipient.get(user) ?? [];
                    for (const task of projectTasks) allowed.push(task);
                    tasksByRecipient.set(user, allowed);
                }
            }),
        );
        emitToUsers(
            recipients.filter((id) => !tasksByRecipient.has(id)),
            event,
            { ...data, tasks: [] },
        );
        for (const [id, allowed] of tasksByRecipient) emitToUser(id, event, { ...data, tasks: allowed });
    } else {
        emitToUsers(recipients, event, data);
    }
    if (!previous) return;

    const removed = blueprintRecipients(previous).filter((id) => !recipients.includes(id));
    emitToUsers(removed, 'pipelines:blueprint:remove', { id: blueprintId });
    for (const [projectId, users] of previous.projects) {
        const currentUsers = new Set(await chainlistProjectRecipients(projectId));
        emitToUsers(
            users.filter((id) => !currentUsers.has(id)),
            'chainlists:project:access:revoked',
            { id: projectId },
        );
    }
}

export async function emitRepeatingChange(action: 'create' | 'modify', repeating: ShapedRepeating) {
    emitToUsers(await pipelineRecipients(repeating.doer_ids), `pipelines:repeating:${action}`, { repeating });
}
