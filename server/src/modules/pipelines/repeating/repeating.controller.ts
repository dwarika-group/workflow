import type { PipelineTimeListQuery, PipelineTimeSearchQuery } from 'modules/pipelines/pipelines.validation';
import type { Request, Response } from 'express';
import { sendSuccess } from 'util/response.util';
import { emitNewRows } from 'modules/chainlists/timeline/timeline.emit';
import { emitToUsers } from 'core/emitter';
import { emitRepeatingChange, pipelineRecipients } from '../pipelines.socket';
import type { RepeatingParam, RepeatingCreateBody, RepeatingLimitCheckParams } from './repeating.types';
import {
    endRepeating,
    fetchRepeating,
    queryRepeating,
    scheduleRepeating,
    verifyRepeatingLimit,
} from './repeating.service';

export const listRepeating = async (req: Request, res: Response) => {
    const { page, order } = req.query as unknown as PipelineTimeListQuery;
    const result = await fetchRepeating(page, req.isWrite === true, req.user!.id, order);
    return sendSuccess(res).data(result).send();
};

export const checkRepeatingLimit = async (req: Request, res: Response) => {
    const { project_id, frequency } = req.params as unknown as RepeatingLimitCheckParams;
    const result = await verifyRepeatingLimit(project_id, frequency);
    return sendSuccess(res).data(result).send();
};

export const searchRepeating = async (req: Request, res: Response) => {
    const { q, page, order } = req.query as unknown as PipelineTimeSearchQuery;
    const result = await queryRepeating(q, page, order, req.isWrite === true, req.user!.id);
    return sendSuccess(res).data(result).send();
};

export const createRepeating = async (req: Request, res: Response) => {
    const { repeating, rowEvents, newRowEvents } = await scheduleRepeating(req.body as RepeatingCreateBody);
    await emitRepeatingChange('create', repeating);
    emitNewRows(rowEvents);
    emitNewRows(newRowEvents);
    return sendSuccess(res)
        .message('Repeating chaintask created.')
        .data({ repeating, rowEvents, newRowEvents })
        .code(201)
        .send();
};

export const discontinueRepeating = async (req: Request, res: Response) => {
    const { repeating_id: id } = req.params as unknown as RepeatingParam;
    const repeating = await endRepeating(id);
    if (!repeating) return res.status(204).end();
    emitToUsers(await pipelineRecipients(repeating.doer_ids), 'pipelines:repeating:discontinue', { id });
    return res.status(204).end();
};
