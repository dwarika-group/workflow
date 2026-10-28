import { getAllRecords, deleteRecords, mergeRecords, reconcileRecords } from 'services/indexedDb';
import type { IndexedDbStore } from 'services/indexedDb';
import type { WeekItem, HolidayItem, ClosureItem, LeaveItem } from 'features/timetables/shared';

export type TimetableKind = 'week' | 'holiday' | 'closure' | 'leave';
type TimetableEntity = WeekItem | HolidayItem | ClosureItem | LeaveItem;

const TIMETABLE_STORE: Record<TimetableKind, IndexedDbStore> = {
    leave: 'DataTimetableLeave',
    closure: 'DataTimetableClosure',
    holiday: 'DataTimetableHoliday',
    week: 'DataTimetableWeek',
};

type TimetableRecord<T extends TimetableEntity> = T & { id: string; created_at: number; updated_at: number };

export async function getCachedTimetable<T extends TimetableEntity>(
    employeeId: string,
    kind: TimetableKind,
): Promise<T[]> {
    const records = await getAllRecords<TimetableRecord<T>>(employeeId, TIMETABLE_STORE[kind]);
    return records.map(({ created_at: _created_at, updated_at: _updated_at, ...item }) => item as unknown as T);
}

export async function cacheTimetableItems<T extends TimetableEntity & { id: string }>(
    employeeId: string,
    kind: TimetableKind,
    items: T[],
): Promise<void> {
    await mergeRecords<TimetableRecord<T>>(
        employeeId,
        TIMETABLE_STORE[kind],
        items as unknown as Array<Partial<TimetableRecord<T>> & { id: string }>,
    );
}

export async function cacheTimetableItem<T extends TimetableEntity & { id: string }>(
    employeeId: string,
    kind: TimetableKind,
    item: T,
): Promise<void> {
    await cacheTimetableItems(employeeId, kind, [item]);
}

export async function removeCachedTimetableItem(employeeId: string, kind: TimetableKind, id: string): Promise<void> {
    await deleteRecords(employeeId, TIMETABLE_STORE[kind], [id]);
}

export async function reconcileCachedTimetable<T extends TimetableEntity & { id: string }>(
    employeeId: string,
    kind: TimetableKind,
    items: T[],
    year?: number,
): Promise<void> {
    const inScope =
        year === undefined
            ? undefined
            : (existing: TimetableRecord<T>) =>
                  'date' in existing && String((existing as { date?: string }).date).startsWith(`${year}-`);
    await reconcileRecords<TimetableRecord<T>>(
        employeeId,
        TIMETABLE_STORE[kind],
        items as unknown as Array<Partial<TimetableRecord<T>> & { id: string }>,
        inScope,
    );
}
