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
import type { RepeatingParam, BlueprintQuery } from './repeating.types';

export const list = listHandler(fetchRepeating);
export const search = searchHandler(searchRepeating);

export const discontinue = async (req: Request, res: Response) => {
    const { repeating_id: id } = req.params as unknown as RepeatingParam;
    const { repeating_id, doer_id } = await endRepeating(id, req.user!.id);
    await emitChecklistEvent(doer_id, doer_id, 'checklists:discontinue', { id: repeating_id });
    return sendSuccess(res).message('Recurring task discontinued.').send();
};

export const remarks = async (req: Request, res: Response) => {
    const { repeating_id } = req.params as unknown as RepeatingParam;
    const { remarks } = req.body as RemarksBody;
    const employeeId = req.user!.id;
    await updateRepeatingRemarks(repeating_id, employeeId, remarks);
    await emitChecklistEvent(employeeId, employeeId, 'checklists:repeating:remarks', { repeating_id, remarks });
    return sendSuccess(res).message('Remark updated.').data({ remarks }).send();
};

export const listBlueprint = async (req: Request, res: Response) => {
    const { frequency } = req.query as unknown as BlueprintQuery;
    const result = await fetchBlueprintOptions(req.user!.id, frequency);
    return sendSuccess(res).data(result).send();
};
