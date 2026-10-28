import type { Request, Response } from 'express';
import { sendSuccess } from 'util/response.util';
import { parsePage } from 'util/list.util';
import { emitToAll } from 'core/emitter';
import type { DayParam, UpdateWeekBody } from './weeks.types';
import { fetchWeeks, modifyWeek } from './weeks.service';

export const listWeeks = async (req: Request, res: Response) => {
    const page = parsePage(req.query.page);
    const result = await fetchWeeks(page);

    return sendSuccess(res).data(result).send();
};

export const updateWeek = async (req: Request, res: Response) => {
    const { day } = req.params as unknown as DayParam;
    const { status } = req.body as UpdateWeekBody;
    const { week, purgedLeaves, convertedLeaves, purgedClosures } = await modifyWeek(day, status);

    emitToAll('timetables:week:modify', { week });

    for (const leave of purgedLeaves) {
        emitToAll('timetables:leave:withdraw', { id: leave.id });
    }

    for (const leave of convertedLeaves) {
        emitToAll('timetables:leave:modify', { leave });
    }

    for (const closure of purgedClosures) {
        emitToAll('timetables:closure:withdraw', { id: closure.id });
    }

    return sendSuccess(res)
        .message('Week schedule updated.')
        .data({ week, purgedLeaves, convertedLeaves, purgedClosures })
        .send();
};
