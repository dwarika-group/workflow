import type { Request, Response } from 'express';
import { sendSuccess } from 'util/response.util';
import { emitNewRows } from 'modules/chainlists/timeline/timeline.emit';
import { emitToAll } from 'core/emitter';
import type {
    RepeatingParam,
    RepeatingCreateBody,
    RepeatingListQuery,
    RepeatingLimitCheckQuery,
    RepeatingSearchQuery,
} from './repeating.types';
import {
    endRepeating,
    fetchRepeating,
    queryRepeating,
    scheduleRepeating,
    verifyRepeatingLimit,
} from './repeating.service';

export const listRepeating = async (req: Request, res: Response) => {
    const { page } = req.query as unknown as RepeatingListQuery;
    const result = await fetchRepeating(page, req.isWrite, req.user!.id);
    return sendSuccess(res).data(result).send();
};

export const checkRepeatingLimit = async (req: Request, res: Response) => {
    const { project_id, frequency } = req.query as unknown as RepeatingLimitCheckQuery;
    const result = await verifyRepeatingLimit(project_id, frequency);
    return sendSuccess(res).data(result).send();
};

export const searchRepeating = async (req: Request, res: Response) => {
    const { q, page, order, year } = req.query as unknown as RepeatingSearchQuery;
    const result = await queryRepeating(q, page, order, year ?? null, req.isWrite, req.user!.id);
    return sendSuccess(res).data(result).send();
};

export const createRepeating = async (req: Request, res: Response) => {
    const { repeating, rowEvents, newRowEvents } = await scheduleRepeating(req.body as RepeatingCreateBody);
    emitToAll('pipelines:repeating:create', { repeating });
    emitNewRows(rowEvents);
    emitNewRows(newRowEvents);
    return sendSuccess(res)
        .message('Repeating chaintask created.')
        .data({ repeating, rowEvents, newRowEvents })
        .code(201)
        .send();
};

export const discontinueRepeating = async (req: Request, res: Response) => {
    const { repeating_id: id } = req.params as unknown as RepeatingParam;
    await endRepeating(id);
    emitToAll('pipelines:repeating:discontinue', { id });
    return sendSuccess(res).message('Repeating chaintask discontinued.').send();
};
