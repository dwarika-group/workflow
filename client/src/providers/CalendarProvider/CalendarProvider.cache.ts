import { updateStoredList } from 'services/indexedDb';
import type { IndexedDbStore } from 'services/indexedDb';

export type TimetableKind = 'week' | 'holiday' | 'closure' | 'leave';

export const TIMETABLE_STORE: Record<TimetableKind, IndexedDbStore> = {
    leave: 'ListTimetableLeaves',
    closure: 'ListTimetableClosures',
    holiday: 'ListTimetableHolidays',
    week: 'ListTimetableWeeks',
};

export const updateTimetable = <T extends { id: string }>(
    employeeId: string,
    kind: TimetableKind,
    update: (items: T[]) => T[],
): Promise<void> => updateStoredList<T>(employeeId, TIMETABLE_STORE[kind], update);
