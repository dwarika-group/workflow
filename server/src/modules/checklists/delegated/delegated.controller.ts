import type { Request, Response } from 'express';
import { listHandler, searchHandler } from 'modules/checklists/checklists.controller';
import { fetchDelegated, searchDelegated, verifyTask, requestRevision } from './delegated.service';
import { sendSuccess } from 'util/response.util';
import { emitToUsers } from 'core/emitter';
import type { RevisionBody } from 'modules/checklists/checklists.validation';
import type { TaskParam } from './delegated.types';

export const list = listHandler(fetchDelegated);
export const search = searchHandler(searchDelegated);

export const verify = async (req: Request, res: Response) => {
    const { task_id: id } = req.params as unknown as TaskParam;
    const { assigner_id, doer_id, completed_at, verified_at } = await verifyTask(id, req.user!.id);
    emitToUsers([doer_id, assigner_id], 'checklists:verify', { id, completed_at, verified_at });
    return sendSuccess(res).message('Task verified.').send();
};

export const revision = async (req: Request, res: Response) => {
    const { task_id: id } = req.params as unknown as TaskParam;
    const { remarks } = req.body as RevisionBody;
    const { assigner_id, doer_id, task, remarks: savedRemarks } = await requestRevision(id, req.user!.id, remarks);
    emitToUsers([doer_id, assigner_id], 'checklists:revision', { task: { ...task, doer_id, remarks: savedRemarks } });
    return sendSuccess(res).message('Revision requested.').send();
};
