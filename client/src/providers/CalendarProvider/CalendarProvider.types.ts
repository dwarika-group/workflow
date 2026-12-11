import type { Dispatch, SetStateAction, MutableRefObject } from 'react';
import type { WeekItem, HolidayItem, ClosureItem, LeaveItem, WeekSchedule } from 'features/timetables/shared';

export type ClosureCreatedHandler = (closure: ClosureItem, tempId: string | null) => void;
export type LeaveCreatedHandler = (leave: LeaveItem, tempId: string | null) => void;

export interface CalendarContextValue {
    ready: boolean;
    weeks: WeekItem[];
    setWeeks: Dispatch<SetStateAction<WeekItem[]>>;
    holidays: HolidayItem[];
    setHolidays: Dispatch<SetStateAction<HolidayItem[]>>;
    closures: ClosureItem[];
    setClosures: Dispatch<SetStateAction<ClosureItem[]>>;
    leaves: LeaveItem[];
    setLeaves: Dispatch<SetStateAction<LeaveItem[]>>;
    closedDates: Set<string>;
    closedWeekdays: Set<number>;
    weekSchedule: WeekSchedule | null;
    leaveDates: Map<string, Set<string>>;
    pendingTempClosureIdsRef: MutableRefObject<string[]>;
    pendingTempLeaveIdsRef: MutableRefObject<string[]>;
    subscribeClosureCreated: (handler: ClosureCreatedHandler) => () => void;
    subscribeLeaveCreated: (handler: LeaveCreatedHandler) => () => void;
}
