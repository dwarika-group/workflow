import type { Request, Response } from 'express';
import { sendSuccess } from 'util/response.util';
import type { BlueprintParam } from './workspace.types';
import type { WorkspaceListQuery, WorkspaceSearchQuery } from './workspace.types';
import { fetchWorkspaceTasks, queryWorkspaceTasks } from './workspace.service';

export const listWorkspaceTasks = async (req: Request, res: Response) => {
    const { blueprint_id: blueprintId } = req.params as unknown as BlueprintParam;
    const { page, order, year } = req.query as unknown as WorkspaceListQuery;
    const result = await fetchWorkspaceTasks(blueprintId, req.user!.id, page, order, year ?? null);
    return sendSuccess(res).data(result).send();
};

export const searchWorkspaceTasks = async (req: Request, res: Response) => {
    const { blueprint_id: blueprintId } = req.params as unknown as BlueprintParam;
    const { q, page, order, year } = req.query as unknown as WorkspaceSearchQuery;
    const result = await queryWorkspaceTasks(blueprintId, q, req.user!.id, page, order, year ?? null);
    return sendSuccess(res).data(result).send();
};
