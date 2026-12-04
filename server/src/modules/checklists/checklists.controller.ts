import type { Request, Response } from 'express';
import { createTasks, completeTask, postponeTask, withdrawTask } from './checklists.service';
import { sendSuccess } from 'util/response.util';
import { emitToUser, emitToUsers } from 'core/emitter';
import type { TaskParam, CreateBody, PostponeBody, ListQuery, SearchQuery } from './checklists.types';

export const listHandler =
    <T>(fetchFn: (employeeId: string, page: number, order: ListQuery['order'], year?: number) => Promise<T>) =>
    async (req: Request, res: Response) => {
        const { page, order, year } = req.query as unknown as ListQuery;
        return sendSuccess(res)
            .data(await fetchFn(req.user!.id, page, order, year))
            .send();
    };

export const searchHandler =
    <T>(
        searchFn: (
            employeeId: string,
            q: string,
            page: number,
            order: SearchQuery['order'],
            year: number | null,
            taskId?: string,
        ) => Promise<T>,
    ) =>
    async (req: Request, res: Response) => {
        const { q, page, order, year, task_id } = req.query as unknown as SearchQuery;
        return sendSuccess(res)
            .data(await searchFn(req.user!.id, q, page, order, year ?? null, task_id))
            .send();
    };

export const create = async (req: Request, res: Response) => {
    const { results } = await createTasks(req.user!.id, req.body as CreateBody, !!req.isWrite);

    for (const r of results) {
        if (r.type === 'recurring') {
            emitToUser(req.user!.id, 'checklists:blueprint:create', {
                rule: { id: r.data.id, name: r.data.name, frequency: r.data.frequency },
            });
            for (const task of r.createdTasks) {
                if (!task.completed_at || !task.verified_at) emitToUser(req.user!.id, 'checklists:create', { task });
            }
        } else if (!r.data.completed_at || !r.data.verified_at) {
            emitToUser(r.data.doer_id, 'checklists:create', { task: r.data });
            if (r.data.assigner_id !== r.data.doer_id) {
                emitToUser(r.data.assigner_id, 'checklists:create', { task: r.data });
            }
        }
    }

    const taskCount = results.reduce(
        (count, result) => count + (result.type === 'task' ? 1 : result.createdTasks.length),
        0,
    );
    return sendSuccess(res)
        .message(taskCount > 1 || results.length > 1 ? 'Tasks created.' : 'Task created.')
        .data(results.map((r) => r.data))
        .code(201)
        .send();
};

export const complete = async (req: Request, res: Response) => {
    const { task_id: id } = req.params as unknown as TaskParam;
    const { assigner_id, doer_id, isSelf } = await completeTask(id, req.user!.id);
    emitToUser(assigner_id, 'checklists:complete', { id, isSelf });
    if (assigner_id !== req.user!.id) {
        emitToUser(req.user!.id, 'checklists:complete', { id, isSelf: false });
    }
    return sendSuccess(res).message('Task marked as complete.').send();
};

export const postpone = async (req: Request, res: Response) => {
    const { task_id: id } = req.params as unknown as TaskParam;
    const { planned_at: bodyPlannedAt } = req.body as PostponeBody;
    const { assigner_id, doer_id, planned_at } = await postponeTask(id, req.user!.id, bodyPlannedAt);
    emitToUsers([doer_id, assigner_id], 'checklists:postpone', { id, planned_at });
    return sendSuccess(res).message('Task postponed.').data({ planned_at }).send();
};

export const withdraw = async (req: Request, res: Response) => {
    const { task_id: id } = req.params as unknown as TaskParam;
    const { assigner_id, doer_id } = await withdrawTask(id, req.user!.id);
    emitToUsers([doer_id, assigner_id], 'checklists:withdraw', { id });
    return sendSuccess(res).message('Task withdrawn.').send();
};
