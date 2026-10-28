import type { Request, Response } from 'express';
import { sendSuccess } from 'util/response.util';
import { err } from 'util/errors.util';
import type { EmployeeParam, QueryRange } from './analyze.types';
import { analyzeEmployee } from './analyze.service';

export const analyze = async (req: Request, res: Response) => {
    const { employee_id: id } = req.params as unknown as EmployeeParam;
    if (!req.isWrite && id !== req.user!.id) {
        throw err('Only your own performance allowed.', 403);
    }
    const result = await analyzeEmployee(id, req.query as unknown as QueryRange);
    return sendSuccess(res).data(result).send();
};
