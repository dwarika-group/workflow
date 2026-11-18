import { emitToAll } from 'core/emitter';
import { interval } from 'job/manager.job';
import logger from 'util/logger.util';
import { latestEmployeeActivities } from './employees.activity';

let cancel: (() => void) | undefined;
let running = false;

export const run = async (): Promise<void> => {
    if (running) return;
    running = true;
    try {
        // The employee list is visible to every authenticated user. emitToAll
        // targets that namespace only; public-form sockets never receive this.
        emitToAll('employees:activity', { employees: await latestEmployeeActivities() });
    } finally {
        running = false;
    }
};

export const start = (): void => {
    if (cancel) return;
    cancel = interval(60_000, () => {
        run().catch((error: Error) => logger.error(`[EmployeePresenceJob] Run failed: ${error.message}`));
    });
};

export const stop = (): void => {
    cancel?.();
    cancel = undefined;
};
