import type { Request, Response } from 'express';
import { sendSuccess } from 'util/response.util';
import { err } from 'util/errors.util';
import type { EmployeeParam, Query } from './disputes.types';
import { listDisputes } from './disputes.service';

export const show = async (req: Request, res: Response) => {
    const { employee_id: id } = req.params as unknown as EmployeeParam;
    if (!req.isWrite && id !== req.user!.id) {
        throw err('Only your own performance allowed.', 403);
    }
    const { from, to, page } = req.query as unknown as Query;
    const result = await listDisputes(id, from, to, page);
    return sendSuccess(res).data(result).send();
};
