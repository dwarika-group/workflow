import type { Dayjs } from 'dayjs';
import type { CustomTimetable, CustomTimetableStatus } from 'features/timetables/shared/utility/types';

export interface OfficeDialogFormData {
    note: string;
    rows: { date: string | null; status: CustomTimetableStatus }[];
}

export interface OfficeRow {
    date: Dayjs | null;
    status: CustomTimetableStatus;
}

export interface OfficeSnapshot {
    note: string;
    rows: Array<{ dateStr: string | null; status: CustomTimetableStatus }>;
}

export interface OfficeDialogProps {
    isOpen: boolean;
    title?: string;
    initialData?: OfficeDialogFormData;
    singleRow?: boolean;
    forceEnable?: boolean;
    closedWeekdays?: Set<number>;
    closedDates?: Set<string>;
    serverFieldErrors?: Record<string, string[]>;
    onAdd: (items: CustomTimetable[]) => void;
    onCancel: () => void;
}
