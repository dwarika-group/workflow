import { emitToAll } from 'core/emitter';
import { employeePresence } from 'util/activity.util';
import { createActivity } from './activity.model';
import { cacheInteraction, cacheLatestActivity, readInteraction, readRecentActivity } from './activity.cache';

const publish = (employeeId: string, activityAt: number | undefined, now: number, interactionAt?: number) => {
    emitToAll('employees:activity', {
        employees: [
            {
                id: employeeId,
                ...employeePresence(
                    activityAt === undefined ? [] : [{ created_at: new Date(activityAt) }],
                    now,
                    undefined,
                    interactionAt,
                ),
            },
        ],
    });
};

export async function recordActivity(employeeId: string): Promise<void> {
    const activity = await createActivity(employeeId);
    const [latest, interactionAt] = await Promise.all([
        cacheLatestActivity(employeeId, activity.created_at),
        readInteraction(employeeId),
    ]);
    publish(employeeId, latest.getTime(), latest.getTime(), interactionAt);
}

export async function recordInteraction(employeeId: string, lockUndo = false): Promise<void> {
    const interactionAt = lockUndo ? (await createActivity(employeeId, true)).created_at.getTime() : Date.now();
    if (!(await cacheInteraction(employeeId, interactionAt, lockUndo))) return;
    publish(employeeId, await readRecentActivity(employeeId), Date.now(), interactionAt);
}
