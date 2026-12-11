import type { Request, Response } from 'express';
import { sendSuccess } from 'util/response.util';
import { emitBroadcastEvent } from './broadcasts.socket';
import type { ListQuery, SearchQuery, CreateBody, BroadcastParam } from './broadcasts.types';
import {
    createBroadcast,
    listBroadcasts,
    searchBroadcasts,
    withdrawBroadcast,
    discontinueBroadcast,
} from './broadcasts.service';
import { wake } from './broadcasts.job';

export const list = async (req: Request, res: Response) => {
    const { page, order } = req.query as unknown as ListQuery;
    const result = await listBroadcasts(page, order);
    return sendSuccess(res).data(result).send();
};

export const create = async (req: Request, res: Response) => {
    const broadcast = await createBroadcast(req.user!.id, req.body as CreateBody);
    await emitBroadcastEvent('broadcasts:create', { broadcast });
    wake();
    return sendSuccess(res).message('Broadcast scheduled.').data(broadcast).code(201).send();
};

export const withdraw = async (req: Request, res: Response) => {
    const { broadcast_id: id } = req.params as unknown as BroadcastParam;
    await withdrawBroadcast(id);
    await emitBroadcastEvent('broadcasts:withdraw', { id });
    wake();
    return sendSuccess(res).message('Broadcast withdrawn.').send();
};

export const discontinue = async (req: Request, res: Response) => {
    const { broadcast_id: id } = req.params as unknown as BroadcastParam;
    const broadcast = await discontinueBroadcast(id);
    await emitBroadcastEvent('broadcasts:discontinue', { broadcast });
    wake();
    return sendSuccess(res).message('Broadcast repeat discontinued.').data(broadcast).send();
};

export const search = async (req: Request, res: Response) => {
    const { q, page, tab, order } = req.query as unknown as SearchQuery;
    const result = await searchBroadcasts(q, page, tab, order);
    return sendSuccess(res).data(result).send();
};
