import type { Request, Response } from 'express';
import { sendSuccess } from 'util/response.util';
import { emitToAll } from 'core/emitter';
import type {
    ProjectParam,
    RowParam,
    RowListQuery,
    RowSearchQuery,
    RowCreateBody,
    ShapedNewRow,
    ShapedRow,
    ShapedTask,
} from './timeline.types';
import { addTimelineRow, refreshPublicForms } from 'modules/chainlists/chainlists.service';
import { broadcastNewWorkspaceTasks } from 'modules/chainlists/workspace/workspace.service';
import { fetchTimelineOptions, fetchTimelineRows, queryTimelineRows, removeRow } from './timeline.service';
import { shapeTask } from './timeline.view';

const emitNewWorkspaceTasks = (row: ShapedRow) => {
    void broadcastNewWorkspaceTasks(
        row.points.filter((p) => p.planned_at !== null && p.resolution === null).map((p) => p.id),
    );
};

const emitNewRows = (newRows: ShapedNewRow[] | undefined) => {
    (newRows ?? []).forEach(({ project_id, blueprint_id, row }) => {
        emitToAll('chainlists:timeline:row:create', { project_id, blueprint_id, row });
        emitNewWorkspaceTasks(row);
    });
};

const emitUpdatedTasks = (project_id: string, tasks: ShapedTask[] | undefined) => {
    if (tasks && tasks.length > 0) emitToAll('chainlists:timeline:task:resolve', { project_id, tasks });
};

export const getTimelineOptions = async (req: Request, res: Response) => {
    const result = await fetchTimelineOptions(req.isWrite, req.user!.id);
    return sendSuccess(res).data(result).send();
};

export const listTimelineRows = async (req: Request, res: Response) => {
    const { project_id: projectId } = req.params as unknown as ProjectParam;
    const { blueprint_id, page, order, year } = req.query as unknown as RowListQuery;
    const result = await fetchTimelineRows(
        projectId,
        blueprint_id,
        page,
        req.isWrite,
        req.user!.id,
        order,
        year ?? null,
    );
    return sendSuccess(res).data(result).send();
};

export const searchTimelineRows = async (req: Request, res: Response) => {
    const { project_id: projectId } = req.params as unknown as ProjectParam;
    const { q, blueprint_id, page, order, year } = req.query as unknown as RowSearchQuery;
    const result = await queryTimelineRows(
        projectId,
        q,
        blueprint_id,
        page,
        order,
        year ?? null,
        req.isWrite,
        req.user!.id,
    );
    return sendSuccess(res).data(result).send();
};

export const createTimelineRow = async (req: Request, res: Response) => {
    const { project_id: projectId } = req.params as unknown as ProjectParam;
    const { blueprint_id: blueprintId, items } = req.body as RowCreateBody;
    const { project_id, blueprint_id, row, newRows, updatedTasks } = await addTimelineRow(
        projectId,
        items,
        blueprintId ?? null,
        req.user!.id,
        req.isWrite,
    );
    emitToAll('chainlists:timeline:row:create', { project_id, blueprint_id, row });
    emitNewWorkspaceTasks(row);
    emitNewRows(newRows);
    emitUpdatedTasks(project_id, updatedTasks);
    return sendSuccess(res).message('Row created.').data({ row, newRows }).code(201).send();
};

export const removeTimelineRow = async (req: Request, res: Response) => {
    const { row_id } = req.params as unknown as RowParam;
    const { project_id, blueprint_id, updatedTasks } = await removeRow(row_id);
    await refreshPublicForms({ projectIds: [project_id] });
    emitToAll('chainlists:timeline:row:remove', { id: row_id, project_id, blueprint_id });
    emitUpdatedTasks(project_id, updatedTasks.map(shapeTask));
    return sendSuccess(res).message('Row removed.').send();
};
