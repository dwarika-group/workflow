import { VirtualizedGrid } from 'layouts';
import { AttendanceItem } from 'features/attendance/records/series';
import type { AttendanceDisplayRow } from 'features/attendance/records/series/AttendanceItem.types';
import type { AttendanceItemRecordProps } from './AttendanceItemRecord.types';

export default function AttendanceItemRecord({ rows, hasFab, header }: AttendanceItemRecordProps) {
    return (
        <VirtualizedGrid
            items={rows}
            minItemWidth={385}
            hasFab={hasFab}
            header={header}
            getKey={(row: AttendanceDisplayRow) => row.date}
            renderItem={(row: AttendanceDisplayRow, index) => <AttendanceItem row={row} index={index} />}
        />
    );
}
