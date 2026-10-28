import type { Request, Response } from 'express';
import { sendSuccess } from 'util/response.util';
import { emitToAll } from 'core/emitter';
import { resolveListQuery } from 'modules/timetables/timetables.util';
import type { ClosureParam, CreateClosureItem, UpdateClosureBody } from './closures.types';
import { createClosures, deleteClosure, fetchClosures, modifyClosure } from './closures.service';

export const listClosures = async (req: Request, res: Response) => {
    const { page, order, year } = resolveListQuery(req);
    const result = await fetchClosures(page, order, year);

    return sendSuccess(res).data(result).send();
};

export const createClosure = async (req: Request, res: Response) => {
    const { closures, purgedLeaves, convertedLeaves } = await createClosures(req.body as CreateClosureItem[]);

    for (const closure of closures) {
        emitToAll('timetables:closure:create', { closure });
    }

    for (const leave of purgedLeaves) {
        emitToAll('timetables:leave:withdraw', { id: leave.id });
    }

    for (const leave of convertedLeaves) {
        emitToAll('timetables:leave:modify', { leave });
    }

    return sendSuccess(res)
        .message(closures.length === 1 ? 'Closure created.' : 'Closures created.')
        .data({ closures, purgedLeaves, convertedLeaves })
        .code(201)
        .send();
};

export const withdrawClosure = async (req: Request, res: Response) => {
    const { closure_id: id } = req.params as unknown as ClosureParam;

    await deleteClosure(id);
    emitToAll('timetables:closure:withdraw', { id });

    return sendSuccess(res).message('Closure withdrawn.').send();
};

export const updateClosure = async (req: Request, res: Response) => {
    const { closure_id: id } = req.params as unknown as ClosureParam;
    const { closure, purgedLeaves, convertedLeaves } = await modifyClosure(id, req.body as UpdateClosureBody);

    emitToAll('timetables:closure:modify', { closure });

    for (const leave of purgedLeaves) {
        emitToAll('timetables:leave:withdraw', { id: leave.id });
    }

    for (const leave of convertedLeaves) {
        emitToAll('timetables:leave:modify', { leave });
    }

    return sendSuccess(res).message('Closure updated.').data({ closure, purgedLeaves, convertedLeaves }).send();
};
