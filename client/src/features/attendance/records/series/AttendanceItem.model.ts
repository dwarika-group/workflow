import { STATUS_LABEL } from 'features/timetables/shared/utility/statusOptions';
import { WEEK_DAY_LABELS } from 'features/timetables/shared/utility/weekDayLabels';
import type { AttendanceSpecialStatus } from './AttendanceItem.types';

export const PUNCH_COLS = 4;
export const PUNCH_LABELS = ['IN', 'OUT', 'IN', 'OUT'] as const;

export const labelSx = {
    fontSize: '0.6rem',
    fontWeight: 700,
    letterSpacing: 0.5,
    lineHeight: 1,
    color: 'text.secondary',
    textTransform: 'uppercase',
} as const;

export const ATTENDANCE_STATUS_COLORS = {
    fullClosure: 'error',
    fullLeave: 'warning',
    halfClosure: 'info',
    halfLeave: 'success',
    onDuty: 'text.disabled',
} as const;

type StatusColorKey = (typeof ATTENDANCE_STATUS_COLORS)[keyof typeof ATTENDANCE_STATUS_COLORS];

export function getSpecialColor(special: AttendanceSpecialStatus): StatusColorKey {
    if (special.kind === 'leave') {
        if (special.status === 'HALF_DAY') return ATTENDANCE_STATUS_COLORS.halfLeave;
        if (special.status === 'LEAVE') return ATTENDANCE_STATUS_COLORS.fullLeave;
        return ATTENDANCE_STATUS_COLORS.onDuty;
    }
    return special.status === 'HALF_DAY' ? ATTENDANCE_STATUS_COLORS.halfClosure : ATTENDANCE_STATUS_COLORS.fullClosure;
}

export function getSpecialTooltip(special: AttendanceSpecialStatus): string {
    const reason =
        special.kind === 'leave' || special.kind === 'closure'
            ? special.note
            : special.kind === 'holiday'
              ? special.name
              : WEEK_DAY_LABELS[special.day];
    return reason ? `${STATUS_LABEL[special.status]}: ${reason}` : STATUS_LABEL[special.status];
}
