import { emitToAll } from 'core/emitter';
import { isEmployeeConnected } from 'core/socket';
import { presenceActivity } from 'util/activity.util';
import { createActivity } from './activity.model';
import { cacheLatestActivity, loadActivitySnapshots } from './activity.cache';

const publish = (employeeId: string, activityAt: number | undefined) => {
    emitToAll('employees:activity', {
        employees: [{ id: employeeId, activity: presenceActivity(activityAt, isEmployeeConnected(employeeId)) }],
    });
};

export async function recordActivity(employeeId: string, lockUndo = false): Promise<void> {
    const activity = await createActivity(employeeId, lockUndo);
    const latest = await cacheLatestActivity(employeeId, activity.created_at);
    publish(employeeId, latest.getTime());
}

export async function publishEmployeePresence(employeeId: string): Promise<void> {
    const snapshot = (await loadActivitySnapshots([employeeId])).get(employeeId);
    publish(employeeId, snapshot?.activityAt);
}
