import type { Request, Response } from 'express';
import { listHandler, searchHandler } from 'modules/checklists/checklists.controller';
import {
    fetchRepeating,
    searchRepeating,
    endRepeating,
    fetchBlueprintOptions,
    updateRepeatingRemarks,
} from './repeating.service';
import { sendSuccess } from 'util/response.util';
import { emitChecklistEvent } from 'modules/checklists/checklists.socket';
import type { RemarksBody } from 'modules/checklists/checklists.validation';
import type { RepeatingParam } from './repeating.types';

export const list = listHandler(fetchRepeating);
export const search = searchHandler(searchRepeating);

export const discontinue = async (req: Request, res: Response) => {
    const { repeating_id: id } = req.params as unknown as RepeatingParam;
    const rule = await endRepeating(id, req.user!.id);
    if (rule) await emitChecklistEvent(rule.doer_id, rule.doer_id, 'checklists:discontinue', { id: rule.repeating_id });
    return res.status(204).end();
};

export const remarks = async (req: Request, res: Response) => {
    const { repeating_id } = req.params as unknown as RepeatingParam;
    const { remarks } = req.body as RemarksBody;
    const employeeId = req.user!.id;
    const rule = await updateRepeatingRemarks(repeating_id, employeeId, remarks);
    await emitChecklistEvent(employeeId, employeeId, 'checklists:repeating:remarks', { repeating_id, remarks });
    return sendSuccess(res).message('Remark updated.').data(rule).send();
};

export const listBlueprint = async (req: Request, res: Response) => {
    const result = await fetchBlueprintOptions(req.user!.id);
    return sendSuccess(res).data(result).send();
};
