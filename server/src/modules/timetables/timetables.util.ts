import type { Request } from 'express';
import { emitToAll } from 'core/emitter';
import { getZonedYear } from 'util/timezone.util';
import type { ListQuery } from './timetables.validation';

export const resolveListQuery = (
    req: Request,
): {
    page: number;
    order: ListQuery['order'];
    year: number;
} => {
    const { page, order, year: rawYear } = req.query as unknown as ListQuery;

    return {
        page,
        order,
        year: rawYear ?? getZonedYear(),
    };
};

export const emitLeaveCascade = (
    purgedLeaves: { id: string }[],
    convertedLeaves: unknown[],
    purgedClosures: { id: string }[] = [],
): void => {
    for (const leave of purgedLeaves) emitToAll('timetables:leave:withdraw', { id: leave.id });
    for (const leave of convertedLeaves) emitToAll('timetables:leave:modify', { leave });
    for (const closure of purgedClosures) emitToAll('timetables:closure:withdraw', { id: closure.id });
};
