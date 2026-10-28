import type { Request } from 'express';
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
