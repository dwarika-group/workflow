import type { Request, Response } from 'express';
import { sendSuccess } from 'util/response.util';
import { err } from 'util/errors.util';
import type { EmployeeParam, Query, SearchQuery } from './disputes.validation';
import { listDisputes, searchDisputes } from './disputes.service';

const targetEmployee = (req: Request): string => {
    const { employee_id: id } = req.params as unknown as EmployeeParam;
    if (!req.isWrite && id !== req.user!.id) throw err('Only your own performance allowed.', 403);
    return id;
};

export const list = async (req: Request, res: Response) => {
    const { from, to, page, order } = req.query as unknown as Query;
    return sendSuccess(res)
        .data(await listDisputes(targetEmployee(req), from, to, page, order))
        .send();
};

export const search = async (req: Request, res: Response) => {
    const { from, to, q, page, order } = req.query as unknown as SearchQuery;
    return sendSuccess(res)
        .data(await searchDisputes(targetEmployee(req), from, to, q, page, order))
        .send();
};
