import type { Request, Response } from 'express';
import { sendSuccess } from 'util/response.util';
import { emitToAll } from 'core/emitter';
import { emitLeaveCascade, resolveListQuery } from 'modules/timetables/timetables.util';
import type { HolidayParam, UpdateHolidayBody } from './holidays.types';
import { fetchHolidays, modifyHoliday } from './holidays.service';

export const listHolidays = async (req: Request, res: Response) => {
    const { page, order, year } = resolveListQuery(req);
    const result = await fetchHolidays(page, order, year);

    return sendSuccess(res).data(result).send();
};

export const updateHoliday = async (req: Request, res: Response) => {
    const { holiday_id: id } = req.params as unknown as HolidayParam;
    const { status } = req.body as UpdateHolidayBody;
    const { holidays, purgedLeaves, convertedLeaves, purgedClosures } = await modifyHoliday(id, status);

    for (const holiday of holidays) {
        emitToAll('timetables:holiday:modify', { holiday });
    }

    emitLeaveCascade(purgedLeaves, convertedLeaves, purgedClosures);

    return sendSuccess(res)
        .message('Holiday updated.')
        .data({ holidays, purgedLeaves, convertedLeaves, purgedClosures })
        .send();
};
