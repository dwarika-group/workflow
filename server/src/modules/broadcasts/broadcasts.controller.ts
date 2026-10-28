import type { Request, Response } from 'express';
import { sendSuccess } from 'util/response.util';
import { emitToAll } from 'core/emitter';
import { getZonedYear } from 'util/timezone.util';
import type { ListQuery, SearchQuery, CreateBody, BroadcastParam } from './broadcasts.types';
import {
    createBroadcast,
    listBroadcasts,
    searchBroadcasts,
    withdrawBroadcast,
    discontinueBroadcast,
} from './broadcasts.service';
import { accelerate } from './broadcasts.job';

export const list = async (req: Request, res: Response) => {
    const { page, order, year: rawYear } = req.query as unknown as ListQuery;
    const year = rawYear ?? getZonedYear();
    const result = await listBroadcasts(page, order, year);
    return sendSuccess(res).data(result).send();
};

export const create = async (req: Request, res: Response) => {
    const broadcast = await createBroadcast(req.user!.id, req.body as CreateBody);
    emitToAll('broadcasts:create', { broadcast });
    if (!req.body.scheduled_at) accelerate();
    return sendSuccess(res).message('Broadcast scheduled.').data(broadcast).code(201).send();
};

export const withdraw = async (req: Request, res: Response) => {
    const { broadcast_id: id } = req.params as unknown as BroadcastParam;
    await withdrawBroadcast(id);
    emitToAll('broadcasts:withdraw', { id });
    return sendSuccess(res).message('Broadcast withdrawn.').send();
};

export const discontinue = async (req: Request, res: Response) => {
    const { broadcast_id: id } = req.params as unknown as BroadcastParam;
    const broadcast = await discontinueBroadcast(id);
    emitToAll('broadcasts:discontinue', { id });
    return sendSuccess(res).message('Broadcast repeat discontinued.').data(broadcast).send();
};

export const search = async (req: Request, res: Response) => {
    const { q, page, tab, order, year } = req.query as unknown as SearchQuery;
    const result = await searchBroadcasts(q, page, tab, order, year ?? null);
    return sendSuccess(res).data(result).send();
};
