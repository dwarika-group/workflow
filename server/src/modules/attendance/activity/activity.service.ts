import { emitToAll } from 'core/emitter';
import { employeePresence } from 'util/activity.util';
import { createActivity } from './activity.model';
import { cacheLatestActivity } from './activity.cache';

export async function recordActivity(employeeId: string): Promise<void> {
    const activity = await createActivity(employeeId);
    const latest = await cacheLatestActivity(employeeId, activity.created_at);
    emitToAll('employees:activity', {
        employees: [{ id: employeeId, ...employeePresence([{ created_at: latest }], latest.getTime()) }],
    });
}
