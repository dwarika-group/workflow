import type { Request, Response } from 'express';
import { sendSuccess, sendError } from 'util/response.util';
import { emitToAll } from 'core/emitter';
import { resolveListQuery } from 'modules/timetables/timetables.util';
import type { LeaveParam, CreateLeaveItem, UpdateLeaveBody } from './leaves.types';
import { createLeaves, deleteLeave, fetchLeaves, getLeaveOwner, modifyLeave } from './leaves.service';

export const listLeaves = async (req: Request, res: Response) => {
    const { page, order, year } = resolveListQuery(req);
    const result = await fetchLeaves(page, order, year);

    return sendSuccess(res).data(result).send();
};

export const createLeave = async (req: Request, res: Response) => {
    const items = req.body as CreateLeaveItem[];

    if (!req.leaveAnyEmployee && items.some((item) => item.employee_id !== req.user!.id)) {
        return sendError(res).message('Only your own leaves allowed.').code(403).send();
    }

    const leaves = await createLeaves(items);

    for (const leave of leaves) {
        emitToAll('timetables:leave:create', { leave });
    }

    return sendSuccess(res)
        .message(leaves.length === 1 ? 'Leave created.' : 'Leaves created.')
        .data(leaves)
        .code(201)
        .send();
};

const isOthersLeave = async (req: Request, id: string): Promise<boolean> => {
    if (req.leaveAnyEmployee) return false;
    const existing = await getLeaveOwner(id);
    return !existing || existing.employee_id !== req.user!.id;
};

export const withdrawLeave = async (req: Request, res: Response) => {
    const { leave_id: id } = req.params as unknown as LeaveParam;

    if (await isOthersLeave(req, id)) {
        return sendError(res).message('Only your own leaves allowed.').code(403).send();
    }

    await deleteLeave(id);
    emitToAll('timetables:leave:withdraw', { id });

    return sendSuccess(res).message('Leave withdrawn.').send();
};

export const updateLeave = async (req: Request, res: Response) => {
    const { leave_id: id } = req.params as unknown as LeaveParam;
    const body = req.body as UpdateLeaveBody;

    if ((!req.leaveAnyEmployee && body.employee_id !== req.user!.id) || (await isOthersLeave(req, id))) {
        return sendError(res).message('Only your own leaves allowed.').code(403).send();
    }

    const leave = await modifyLeave(id, body);

    emitToAll('timetables:leave:modify', { leave });

    return sendSuccess(res).message('Leave updated.').data(leave).send();
};
