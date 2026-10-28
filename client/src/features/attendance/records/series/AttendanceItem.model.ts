import { STATUS_LABEL } from 'features/timetables/shared/utility/statusOptions';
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

export type StatusColorKey = 'success' | 'warning' | 'error' | 'info' | 'secondary';

export function getSpecialColor(special: AttendanceSpecialStatus): StatusColorKey {
    if (special.kind === 'leave') {
        if (special.status === 'HALF_DAY') return 'warning';
        if (special.status === 'LEAVE') return 'error';
        return 'secondary';
    }
    return special.status === 'HALF_DAY' ? 'info' : 'success';
}

export function getSpecialTooltip(special: AttendanceSpecialStatus): string {
    const reason =
        special.kind === 'leave' || special.kind === 'closure'
            ? special.note
            : special.kind === 'holiday'
              ? special.name
              : null;
    return reason ? `${STATUS_LABEL[special.status]}: ${reason}` : STATUS_LABEL[special.status];
}
