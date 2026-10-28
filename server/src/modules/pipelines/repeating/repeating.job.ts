import { emitToAll } from 'core/emitter';
import logger from 'util/logger.util';
import { register } from 'job/manager.job';
import { isZonedMidnightHour } from 'util/timezone.util';
import { broadcastNewWorkspaceTasks } from 'modules/chainlists/workspace/workspace.service';
import { spawnDueRepeating } from './repeating.service';

export const run = async (): Promise<void> => {
    const results = await spawnDueRepeating();
    for (const { project_id, blueprint_id, row } of results) {
        emitToAll('chainlists:timeline:row:create', { project_id, blueprint_id, row });
        await broadcastNewWorkspaceTasks(
            row.points.filter((p) => p.planned_at !== null && p.resolution === null).map((p) => p.id),
        );
    }
};

export const start = (): void => {
    run().catch((e: Error) => logger.error(`[ChainlistJob] Run failed: ${e.message}`));
    register(() => {
        if (isZonedMidnightHour()) {
            run().catch((e: Error) => logger.error(`[ChainlistJob] Run failed: ${e.message}`));
        }
    });
};
