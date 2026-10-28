import type { ReactNode } from 'react';
import type { AttendanceDisplayRow } from 'features/attendance/records/series/AttendanceItem.types';

export interface AttendanceItemRecordProps {
    rows: AttendanceDisplayRow[];
    hasFab?: boolean;
    header?: ReactNode;
}
