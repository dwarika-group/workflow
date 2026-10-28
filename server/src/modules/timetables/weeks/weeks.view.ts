import type { WeekRow } from './weeks.model';

export const shapeWeek = (w: WeekRow) => ({
    id: w.id,
    day: w.day,
    status: w.status,
});
