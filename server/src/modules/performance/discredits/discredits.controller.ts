import type { Request, Response } from 'express';
import { err } from 'util/errors.util';
import { sendSuccess } from 'util/response.util';
import { emitPerformanceEvent } from 'modules/performance/performance.socket';
import type { DeducteeParam, DiscreditParam, ListQuery, SearchQuery, CreateBody, ModifyBody } from './discredits.types';
import {
    createDiscredits,
    listDiscredits,
    modifyDiscredit,
    searchDiscredits,
    withdrawDiscredit,
} from './discredits.service';

export const list = async (req: Request, res: Response) => {
    const { deductee_id } = req.params as unknown as DeducteeParam;
    const targetId = req.isWrite ? deductee_id : req.user!.id;
    const { page, order } = req.query as unknown as ListQuery;
    const result = await listDiscredits(targetId, page, order);
    return sendSuccess(res).data(result).send();
};

export const search = async (req: Request, res: Response) => {
    const { deductee_id } = req.params as unknown as DeducteeParam;
    const targetId = req.isWrite ? deductee_id : req.user!.id;
    const { q, page, order } = req.query as unknown as SearchQuery;
    const result = await searchDiscredits(targetId, q, page, order);
    return sendSuccess(res).data(result).send();
};

export const create = async (req: Request, res: Response) => {
    const items = req.body as CreateBody;
    const deductorId = req.user!.id;
    if (items.some(({ deductor_id }) => deductor_id !== deductorId)) {
        throw err('Deductor must be the signed-in employee.', 403);
    }
    const discredits = await createDiscredits(
        items.map(({ deductor_id: _deductor_id, ...item }) => item),
        deductorId,
    );
    await Promise.all(
        discredits.map((discredit) =>
            emitPerformanceEvent(discredit.deductee_id, 'performance:discredit:create', { discredit }),
        ),
    );
    return sendSuccess(res)
        .message(discredits.length === 1 ? 'Discredit entry created.' : 'Discredit entries created.')
        .data(discredits)
        .code(201)
        .send();
};

export const modify = async (req: Request, res: Response) => {
    const { discredit_id } = req.params as unknown as DiscreditParam;
    const discredit = await modifyDiscredit(discredit_id, req.body as ModifyBody);
    await emitPerformanceEvent(discredit.deductee_id, 'performance:discredit:modify', { discredit });
    return sendSuccess(res).message('Discredit entry updated.').data(discredit).send();
};

export const withdraw = async (req: Request, res: Response) => {
    const { discredit_id } = req.params as unknown as DiscreditParam;
    const { deductee_id } = await withdrawDiscredit(discredit_id);
    await emitPerformanceEvent(deductee_id, 'performance:discredit:withdraw', { id: discredit_id, deductee_id });
    return sendSuccess(res).message('Discredit entry withdrawn.').send();
};
