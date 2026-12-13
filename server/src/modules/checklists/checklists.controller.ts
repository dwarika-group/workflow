import type { Request, Response } from 'express';
import { createTasks, completeTask, postponeTask, withdrawTask, updateTaskRemarks } from './checklists.service';
import { sendSuccess } from 'util/response.util';
import { emitChecklistEvent } from './checklists.socket';
import type { RemarksBody } from './checklists.validation';
import type { TaskParam, CreateBody, PostponeBody, ListQuery, SearchQuery } from './checklists.types';

export const listHandler =
    <T>(fetchFn: (employeeId: string, page: number, order: ListQuery['order']) => Promise<T>) =>
    async (req: Request, res: Response) => {
        const { page, order } = req.query as unknown as ListQuery;
        return sendSuccess(res)
            .data(await fetchFn(req.user!.id, page, order))
            .send();
    };

export const searchHandler =
    <T>(
        searchFn: (
            employeeId: string,
            q: string,
            page: number,
            order: SearchQuery['order'],
            taskId?: string,
        ) => Promise<T>,
    ) =>
    async (req: Request, res: Response) => {
        const { q, page, order, task_id } = req.query as unknown as SearchQuery;
        return sendSuccess(res)
            .data(await searchFn(req.user!.id, q, page, order, task_id))
            .send();
    };

export const create = async (req: Request, res: Response) => {
    const { results } = await createTasks(req.user!.id, req.body as CreateBody, !!req.isWrite);

    await Promise.all(
        results.map(async (r) => {
            if (r.type === 'task') {
                await emitChecklistEvent(r.data.assigner_id, r.data.doer_id, 'checklists:create', { task: r.data });
                return;
            }
            const { id, doer_id, name, frequency } = r.data;
            await emitChecklistEvent(doer_id, doer_id, 'checklists:blueprint:create', {
                rule: { id, doer_id, name, frequency },
            });
            await Promise.all(
                r.createdTasks.map((task) => emitChecklistEvent(doer_id, doer_id, 'checklists:create', { task })),
            );
        }),
    );

    const taskCount = results.reduce(
        (count, result) => count + (result.type === 'task' ? 1 : result.createdTasks.length),
        0,
    );
    return sendSuccess(res)
        .message(taskCount > 1 || results.length > 1 ? 'Tasks created.' : 'Task created.')
        .data(
            results.map((r) => {
                if (r.type === 'task') return r.data;
                const { remarks, ...rule } = r.data;
                return { ...rule, ...(remarks && { remarks }) };
            }),
        )
        .code(201)
        .send();
};

export const complete = async (req: Request, res: Response) => {
    const { task_id: id } = req.params as unknown as TaskParam;
    const { assigner_id, doer_id, isSelf, completed_at } = await completeTask(id, req.user!.id);
    await emitChecklistEvent(assigner_id, doer_id, 'checklists:complete', { id, isSelf, completed_at });
    return sendSuccess(res).message('Task marked as complete.').send();
};

export const postpone = async (req: Request, res: Response) => {
    const { task_id: id } = req.params as unknown as TaskParam;
    const { planned_at: bodyPlannedAt, remarks } = req.body as PostponeBody;
    const { assigner_id, doer_id, ...changes } = await postponeTask(id, req.user!.id, bodyPlannedAt, remarks);
    await emitChecklistEvent(assigner_id, doer_id, 'checklists:postpone', { id, ...changes });
    return sendSuccess(res)
        .message('Task postponed.')
        .data({ planned_at: changes.planned_at, ...(changes.remarks ? { remarks: changes.remarks } : {}) })
        .send();
};

export const withdraw = async (req: Request, res: Response) => {
    const { task_id: id } = req.params as unknown as TaskParam;
    const { assigner_id, doer_id } = await withdrawTask(id, req.user!.id);
    await emitChecklistEvent(assigner_id, doer_id, 'checklists:withdraw', { id });
    return sendSuccess(res).message('Task withdrawn.').send();
};

export const remarks = async (req: Request, res: Response) => {
    const { task_id: id } = req.params as unknown as TaskParam;
    const body = req.body as RemarksBody;
    const { assigner_id, doer_id, repeating_id, remarks } = await updateTaskRemarks(id, req.user!.id, body.remarks);
    await emitChecklistEvent(assigner_id, doer_id, 'checklists:remarks', {
        id,
        remarks,
        ...(repeating_id && { repeating_id }),
    });
    return sendSuccess(res)
        .message('Remark updated.')
        .data(remarks ? { remarks } : {})
        .send();
};
