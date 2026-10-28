import type { HolidayRow } from './holidays.model';
import { fmtDate } from 'modules/timetables/timetables.view';

export const shapeHoliday = (h: HolidayRow) => ({
    id: h.id,
    holiday_name_id: h.holiday_name_id,
    name: h.holiday_name.name,
    date: fmtDate(h.date),
    status: h.status,
});
