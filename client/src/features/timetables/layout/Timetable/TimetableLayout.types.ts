import type { OfficeDialogFormData } from 'features/timetables/office/dialog';
import type { LeaveFormData } from 'features/timetables/leave/dialog';
import type { CustomTimetable, EmployeeLeave } from 'features/timetables/shared/utility/types';

export interface ClosureDialogView {
    title?: string;
    initialData?: OfficeDialogFormData;
    singleRow: boolean;
    forceEnable: boolean;
    onAdd: (items: CustomTimetable[]) => void;
}

export interface LeaveDialogView {
    title?: string;
    initialData?: LeaveFormData;
    singleRow: boolean;
    forceEnable: boolean;
    onAdd: (entries: EmployeeLeave[]) => void;
}
