import 'fake-indexeddb/auto';
import { describe, expect, it } from 'vitest';
import { readStoredList } from 'services/indexedDb';
import { enqueueUndoable } from 'providers/ToastProvider/enqueueUndoable';
import type { EnqueueOptions } from 'providers/ToastProvider/ToastProvider.types';
import { TIMETABLE_STORE, updateTimetable } from 'providers/CalendarProvider/CalendarProvider.cache';
import { jsonEqual, replaceByIdStable } from 'utils/pagination';
import type { ClosureItem, LeaveItem, WeekItem } from 'features/timetables/shared/utility/types';

const leave = (id: string, status: LeaveItem['status'] = 'LEAVE'): LeaveItem => ({
    id,
    date: '2026-12-30',
    note: '',
    status,
    employee_id: 'emp',
});

const closure = (id: string, note: string): ClosureItem => ({
    id,
    employee_id: 'emp',
    note,
    date: '2026-12-31',
    status: 'CLOSED',
});

const syncLeaves = (owner: string, server: LeaveItem[]) =>
    updateTimetable<LeaveItem>(owner, 'leave', (prev) =>
        replaceByIdStable(prev, [...prev.filter(({ id }) => id.startsWith('temp_')), ...server], jsonEqual),
    );

const syncClosures = (owner: string, server: ClosureItem[]) =>
    updateTimetable<ClosureItem>(owner, 'closure', (prev) =>
        replaceByIdStable(prev, [...prev.filter(({ id }) => id.startsWith('temp_')), ...server], jsonEqual),
    );

const queue = () => {
    const queued: EnqueueOptions[] = [];
    const enqueue = (options: EnqueueOptions) => (queued.push(options), () => {});
    return { queued, enqueue };
};

describe('timetable pending undo changes', () => {
    it('keeps a removed leave hidden when the calendar resyncs during the toast', async () => {
        const owner = 'timetable-remove';
        await syncLeaves(owner, [leave('a'), leave('b')]);
        const { enqueue } = queue();
        void updateTimetable<LeaveItem>(owner, 'leave', (ls) => ls.filter(({ id }) => id !== 'b'));
        enqueueUndoable(enqueue, {
            message: 'Leave will be removed',
            failure: 'Failed to remove leave',
            commit: () => Promise.resolve(),
            pending: [{ employeeId: owner, store: TIMETABLE_STORE.leave, ids: ['b'] }],
        });
        await syncLeaves(owner, [leave('a'), leave('b')]);
        expect((await readStoredList<LeaveItem>(owner, TIMETABLE_STORE.leave)).map(({ id }) => id)).toEqual(['a']);
    });

    it('keeps an edited closure and a temp closure, and restores the original on undo', async () => {
        const owner = 'timetable-edit';
        await syncClosures(owner, [closure('c', 'Old')]);
        const { queued, enqueue } = queue();
        void updateTimetable<ClosureItem>(owner, 'closure', (cs) => [
            closure('temp_closure_1', 'Temp'),
            ...cs.map((c) => (c.id === 'c' ? closure('c', 'New') : c)),
        ]);
        enqueueUndoable(enqueue, {
            message: 'Closure will be updated',
            failure: 'Failed to update closure',
            commit: () => Promise.resolve(),
            revert: () =>
                void updateTimetable<ClosureItem>(owner, 'closure', (cs) =>
                    replaceByIdStable(cs, [closure('c', 'Old'), ...cs.filter(({ id }) => id !== 'c')], jsonEqual),
                ),
            pending: [{ employeeId: owner, store: TIMETABLE_STORE.closure, ids: ['c'] }],
        });
        await syncClosures(owner, [closure('c', 'Old')]);
        const stored = await readStoredList<ClosureItem>(owner, TIMETABLE_STORE.closure);
        expect(stored.find(({ id }) => id === 'c')?.note).toBe('New');
        expect(stored.some(({ id }) => id === 'temp_closure_1')).toBe(true);
        queued[0]!.onUndo?.();
        await syncClosures(owner, [closure('c', 'Old')]);
        const reverted = await readStoredList<ClosureItem>(owner, TIMETABLE_STORE.closure);
        expect(reverted.find(({ id }) => id === 'c')?.note).toBe('Old');
    });

    it('keeps a week day status and its cascaded leaves until the toast commits', async () => {
        const owner = 'timetable-week';
        const open: WeekItem = { id: 'w2', day: 2, status: 'OPEN' };
        await updateTimetable<WeekItem>(owner, 'week', () => [open]);
        await syncLeaves(owner, [leave('p'), leave('h')]);
        const { queued, enqueue } = queue();
        void updateTimetable<WeekItem>(owner, 'week', (ws) => ws.map((w) => ({ ...w, status: 'HALF_DAY' })));
        void updateTimetable<LeaveItem>(owner, 'leave', (ls) =>
            ls.filter(({ id }) => id !== 'p').map((l) => (l.id === 'h' ? { ...l, status: 'HALF_DAY' } : l)),
        );
        enqueueUndoable(enqueue, {
            message: 'Week day will be updated',
            failure: 'Failed to update week day',
            commit: () => Promise.resolve(),
            pending: [
                { employeeId: owner, store: TIMETABLE_STORE.week, ids: ['w2'] },
                { employeeId: owner, store: TIMETABLE_STORE.leave, ids: ['p', 'h'] },
            ],
        });
        await updateTimetable<WeekItem>(owner, 'week', (prev) => replaceByIdStable(prev, [open], jsonEqual));
        await syncLeaves(owner, [leave('p'), leave('h')]);
        expect(await readStoredList<WeekItem>(owner, TIMETABLE_STORE.week)).toEqual([{ ...open, status: 'HALF_DAY' }]);
        expect(await readStoredList<LeaveItem>(owner, TIMETABLE_STORE.leave)).toEqual([leave('h', 'HALF_DAY')]);
        await queued[0]!.onCommit?.();
        await updateTimetable<WeekItem>(owner, 'week', (prev) => replaceByIdStable(prev, [open], jsonEqual));
        expect(await readStoredList<WeekItem>(owner, TIMETABLE_STORE.week)).toEqual([open]);
    });
});
