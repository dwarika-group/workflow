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

const targetDeductee = (req: Request): string => {
    const { deductee_id } = req.params as unknown as DeducteeParam;
    if (!req.isWrite && deductee_id !== req.user!.id) throw err('Only your own performance allowed.', 403);
    return deductee_id;
};

export const list = async (req: Request, res: Response) => {
    const { page, order } = req.query as unknown as ListQuery;
    return sendSuccess(res)
        .data(await listDiscredits(targetDeductee(req), page, order))
        .send();
};

export const search = async (req: Request, res: Response) => {
    const { q, page, order } = req.query as unknown as SearchQuery;
    return sendSuccess(res)
        .data(await searchDiscredits(targetDeductee(req), q, page, order))
        .send();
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
    const discredit = await withdrawDiscredit(discredit_id);
    if (discredit) {
        await emitPerformanceEvent(discredit.deductee_id, 'performance:discredit:withdraw', {
            id: discredit_id,
            deductee_id: discredit.deductee_id,
        });
    }
    return res.status(204).end();
};
