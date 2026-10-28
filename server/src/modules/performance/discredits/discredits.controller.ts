import type { Request, Response } from 'express';
import { sendSuccess } from 'util/response.util';
import { emitToAll } from 'core/emitter';
import type { EmployeeParam, DiscreditParam, ListQuery, SearchQuery, CreateBody, ModifyBody } from './discredits.types';
import {
    createDiscredits,
    listDiscredits,
    modifyDiscredit,
    searchDiscredits,
    withdrawDiscredit,
} from './discredits.service';

export const list = async (req: Request, res: Response) => {
    const { employee_id } = req.params as unknown as EmployeeParam;
    const targetId = req.isWrite ? (employee_id ?? req.user!.id) : req.user!.id;
    const { page } = req.query as unknown as ListQuery;
    const result = await listDiscredits(targetId, page);
    return sendSuccess(res).data(result).send();
};

export const search = async (req: Request, res: Response) => {
    const { employee_id } = req.params as unknown as EmployeeParam;
    const targetId = req.isWrite ? (employee_id ?? req.user!.id) : req.user!.id;
    const { q, page, order, year } = req.query as unknown as SearchQuery;
    const result = await searchDiscredits(targetId, q, page, order, year ?? null);
    return sendSuccess(res).data(result).send();
};

export const create = async (req: Request, res: Response) => {
    const discredits = await createDiscredits(req.body as CreateBody);
    for (const discredit of discredits) {
        emitToAll('performance:discredit:create', { discredit });
    }
    return sendSuccess(res)
        .message(discredits.length === 1 ? 'Discredit entry created.' : 'Discredit entries created.')
        .data(discredits)
        .code(201)
        .send();
};

export const modify = async (req: Request, res: Response) => {
    const { discredit_id } = req.params as unknown as DiscreditParam;
    const discredit = await modifyDiscredit(discredit_id, req.user!.id, req.body as ModifyBody);
    emitToAll('performance:discredit:modify', { discredit });
    return sendSuccess(res).message('Discredit entry updated.').data(discredit).send();
};

export const withdraw = async (req: Request, res: Response) => {
    const { discredit_id } = req.params as unknown as DiscreditParam;
    const { employee_id } = await withdrawDiscredit(discredit_id);
    emitToAll('performance:discredit:withdraw', { id: discredit_id, employee_id });
    return sendSuccess(res).message('Discredit entry withdrawn.').send();
};
