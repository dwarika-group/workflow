import type { ClosureRow } from './closures.model';
import { fmtDate } from 'modules/timetables/timetables.view';

export const shapeClosure = (c: ClosureRow) => ({
    id: c.id,
    note: c.note,
    date: fmtDate(c.date),
    status: c.status,
});
