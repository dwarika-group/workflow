import CalendarViewWeekIcon from '@mui/icons-material/CalendarViewWeekTwoTone';
import PublicIcon from '@mui/icons-material/PublicTwoTone';
import BusinessIcon from '@mui/icons-material/BusinessTwoTone';
import FlightIcon from '@mui/icons-material/FlightTwoTone';
import type { OfficeDialogFormData } from 'features/timetables/office/dialog';
import type { LeaveFormData } from 'features/timetables/leave/dialog';
import type { ClosureItem, LeaveItem } from 'features/timetables/shared';

export const TABS = [
    { id: 'LEAVES', label: 'Leaves', icon: FlightIcon, hint: 'Search leaves…' },
    { id: 'CLOSURES', label: 'Closures', icon: BusinessIcon, hint: 'Search closures…' },
    { id: 'HOLIDAYS', label: 'Holidays', icon: PublicIcon, hint: 'Search holidays…' },
    { id: 'WEEKS', label: 'Weeks', icon: CalendarViewWeekIcon, hint: 'Search weeks…' },
] as const;

export const WEEK_DAY_LABELS = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];

export const toClosureDialogData = (closure: ClosureItem): OfficeDialogFormData => ({
    note: closure.note,
    rows: [{ date: closure.date, status: closure.status }],
});

export const toLeaveDialogData = (leave: LeaveItem): LeaveFormData => ({
    employee_id: leave.employee_id,
    note: leave.note,
    rows: [{ date: leave.date, status: leave.status }],
});
