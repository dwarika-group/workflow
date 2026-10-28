import type { AttendanceRow } from './records.model';

export const shapeAttendance = (a: AttendanceRow) => ({
    id: a.id,
    employee_id: a.employee_id,
    device_id: a.device_id,
    status: a.status,
    checked_at: a.checked_at,
    created_at: a.created_at,
});
