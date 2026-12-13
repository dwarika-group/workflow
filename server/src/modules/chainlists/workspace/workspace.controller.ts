import type { Request, Response } from 'express';
import { sendSuccess } from 'util/response.util';
import type { ChainlistListQuery, ChainlistSearchQuery } from './workspace.types';
import { fetchWorkspaceTasks, queryWorkspaceTasks } from './workspace.service';

export const listWorkspaceTasks = async (req: Request, res: Response) => {
    const { page, order } = req.query as unknown as ChainlistListQuery;
    const result = await fetchWorkspaceTasks(req.user!.id, page, order);
    return sendSuccess(res).data(result).send();
};

export const searchWorkspaceTasks = async (req: Request, res: Response) => {
    const { q, page, order } = req.query as unknown as ChainlistSearchQuery;
    const result = await queryWorkspaceTasks(q, req.user!.id, page, order);
    return sendSuccess(res).data(result).send();
};
