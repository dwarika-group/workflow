import { getStatusOptions } from 'features/timetables/shared/utility/statusOptions';
import type { LeaveItem } from 'features/timetables/shared/utility/types';
import type { LeaveFormData, LeaveStatus } from './LeaveDialog.types';

export const STATUS_OPTIONS = getStatusOptions(['OPEN', 'CLOSED']) as { value: LeaveStatus; label: string }[];

export const MIN_NOTE_CHARS = 10;

export const blocksLeaveStatus = (existing: LeaveStatus, incoming: LeaveStatus): boolean =>
    existing === 'LEAVE' || (existing === 'HALF_DAY' && incoming !== 'ON_DUTY');

export const toLeaveDialogData = (leave: LeaveItem): LeaveFormData => ({
    id: leave.id,
    employee_id: leave.employee_id,
    note: leave.note,
    rows: [{ date: leave.date, status: leave.status }],
});
