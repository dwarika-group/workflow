import type { LeaveRow } from './leaves.model';
import { fmtDate } from 'modules/timetables/timetables.view';

export const shapeLeave = (l: LeaveRow) => ({
    id: l.id,
    date: fmtDate(l.date),
    note: l.note,
    status: l.status,
    employee_id: l.employee_id,
});
