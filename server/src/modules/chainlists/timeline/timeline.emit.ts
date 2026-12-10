import { emitChainlistProjectEvent } from 'modules/chainlists/chainlists.socket';
import { broadcastNewWorkspaceTasks } from 'modules/chainlists/workspace/workspace.service';
import type { ShapedNewRow, ShapedRow, ShapedTask } from './timeline.types';

export const emitNewWorkspaceTasks = (row: ShapedRow) => {
    void broadcastNewWorkspaceTasks(
        row.points.filter((p) => p.planned_at !== null && p.resolution === null).map((p) => p.id),
    );
};

export const emitNewRows = (newRows: ShapedNewRow[] | undefined) => {
    (newRows ?? []).forEach(({ project_id, blueprint_id, row }) => {
        void emitChainlistProjectEvent(project_id, 'chainlists:timeline:row:create', { project_id, blueprint_id, row });
        emitNewWorkspaceTasks(row);
    });
};

export const emitUpdatedTasks = (project_id: string, tasks: ShapedTask[] | undefined) => {
    if (tasks && tasks.length > 0)
        void emitChainlistProjectEvent(project_id, 'chainlists:timeline:task:resolve', { project_id, tasks });
};
