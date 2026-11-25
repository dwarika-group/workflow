import { emitToAll } from 'core/emitter';
import { employeePresence } from 'util/activity.util';
import { createActivity } from './activity.model';

export async function recordActivity(employeeId: string): Promise<void> {
    const activity = await createActivity(employeeId);
    emitToAll('employees:activity', {
        employees: [{ id: employeeId, ...employeePresence([activity], activity.created_at.getTime()) }],
    });
}
