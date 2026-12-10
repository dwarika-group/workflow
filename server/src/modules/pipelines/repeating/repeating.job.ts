import { emitChainlistProjectEvent } from 'modules/chainlists/chainlists.socket';
import logger from 'util/logger.util';
import { scheduleDailyAtMidnight } from 'job/manager.job';
import { broadcastNewWorkspaceTasks } from 'modules/chainlists/workspace/workspace.service';
import { spawnDueRepeating } from './repeating.service';

export const run = async (): Promise<void> => {
    const results = await spawnDueRepeating();
    for (const { project_id, blueprint_id, row } of results) {
        void emitChainlistProjectEvent(project_id, 'chainlists:timeline:row:create', { project_id, blueprint_id, row });
        await broadcastNewWorkspaceTasks(
            row.points.filter((p) => p.planned_at !== null && p.resolution === null).map((p) => p.id),
        );
    }
};

export const start = scheduleDailyAtMidnight(run, (error) => {
    logger.error(`[ChainlistJob] Run failed: ${(error as Error).message}`);
});
