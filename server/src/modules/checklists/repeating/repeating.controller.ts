import type { Request, Response } from 'express';
import { previewRepeatingBackfill } from 'modules/checklists/checklists.service';
import type { BackfillPreviewBody } from 'modules/checklists/checklists.validation';
import { listHandler, searchHandler } from 'modules/checklists/checklists.controller';
import { fetchRepeating, searchRepeating, endRepeating, fetchBlueprintOptions } from './repeating.service';
import { sendSuccess } from 'util/response.util';
import { emitToUser } from 'core/emitter';
import type { RepeatingParam, BlueprintQuery } from './repeating.types';

export const list = listHandler(fetchRepeating);
export const search = searchHandler(searchRepeating);

export const previewBackfill = async (req: Request, res: Response) => {
    const dates = await previewRepeatingBackfill(req.user!.id, req.body as BackfillPreviewBody);
    return sendSuccess(res).data(dates).send();
};

export const discontinue = async (req: Request, res: Response) => {
    const { repeating_id: id } = req.params as unknown as RepeatingParam;
    const { overdue, repeating_id } = await endRepeating(id, req.user!.id);
    emitToUser(req.user!.id, 'checklists:discontinue', { id: repeating_id });
    for (const task of overdue) emitToUser(req.user!.id, 'checklists:create', { task });
    return sendSuccess(res).message('Recurring task discontinued.').send();
};

export const listBlueprint = async (req: Request, res: Response) => {
    const { frequency } = req.query as unknown as BlueprintQuery;
    const result = await fetchBlueprintOptions(req.user!.id, frequency);
    return sendSuccess(res).data(result).send();
};
