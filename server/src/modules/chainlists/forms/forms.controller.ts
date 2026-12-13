import type { Request, Response } from 'express';
import { sendSuccess } from 'util/response.util';
import type { ChainlistListQuery, ChainlistSearchQuery } from '../list.validation';
import { listForms, searchForms } from './forms.service';

export const getForms = async (req: Request, res: Response) => {
    const { page, order } = req.query as unknown as ChainlistListQuery;
    return sendSuccess(res)
        .data(await listForms(req.user!.id, req.isWrite === true, page, order))
        .send();
};

export const findForms = async (req: Request, res: Response) => {
    const { q, page, order } = req.query as unknown as ChainlistSearchQuery;
    return sendSuccess(res)
        .data(await searchForms(req.user!.id, req.isWrite === true, q, page, order))
        .send();
};
