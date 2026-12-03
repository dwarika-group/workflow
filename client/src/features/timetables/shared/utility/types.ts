export type DayStatus = 'OPEN' | 'HALF_DAY' | 'CLOSED';
type TimetableStatus = 'HALF_DAY' | 'CLOSED';
type LeaveStatus = 'HALF_DAY' | 'LEAVE' | 'ON_DUTY';
export type CustomTimetableStatus = TimetableStatus;
export type WeekDay = 0 | 1 | 2 | 3 | 4 | 5 | 6;

export type WeekSchedule = Record<WeekDay, DayStatus>;

export interface WeekItem {
    id: string;
    day: WeekDay;
    status: DayStatus;
}

export interface HolidayItem {
    id: string;
    name: string;
    date: string;
    status: DayStatus;
}

export interface ClosureItem {
    id: string;
    employee_id?: string | null;
    note: string;
    date: string;
    status: TimetableStatus;
}

export interface LeaveItem {
    id: string;
    date: string;
    note: string;
    status: LeaveStatus;
    employee_id: string;
}

export interface EmployeeLeave {
    id: string;
    employee_id: string;
    note: string;
    date: string;
    status: LeaveStatus;
}

export interface CustomTimetable {
    id: string;
    note: string;
    date: string;
    status: CustomTimetableStatus;
}
