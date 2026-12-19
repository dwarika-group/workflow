import type { OfficeDialogFormData } from 'features/timetables/office/dialog';
import type { DayStatus, WeekDay } from 'features/timetables/shared/utility/types';

export interface WeekDialogInstance {
    day: WeekDay;
    forceEnable: boolean;
    status?: DayStatus;
}

export interface HolidayDialogInstance {
    id: string;
    forceEnable: boolean;
    status?: DayStatus;
}

export interface ClosureDialogInstance {
    modifyId: string | null;
    initialData?: OfficeDialogFormData;
    forceEnable: boolean;
    serverErrors?: Record<string, string[]>;
}
