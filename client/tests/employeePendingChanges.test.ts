import 'fake-indexeddb/auto';
import { describe, expect, it } from 'vitest';
import { readStoredList } from 'services/indexedDb';
import {
    EMPLOYEES_STORE,
    fromStoredEmployee,
    updateStoredEmployees,
    type StoredEmployee,
} from 'providers/EmployeeProvider/EmployeeProvider.cache';
import type { Employee } from 'providers/EmployeeProvider';
import { enqueueUndoable } from 'providers/ToastProvider/enqueueUndoable';
import type { EnqueueOptions } from 'providers/ToastProvider/ToastProvider.types';

const employee = (id: string, fields: Partial<Employee> = {}) =>
    ({ id, name: id, phone: id, permissions: [], ...fields }) as unknown as Employee;

const serverSync = (owner: string, list: Employee[]) =>
    updateStoredEmployees(owner, (prev) => [...list, ...prev.filter(({ is_pending }) => is_pending)]);

const listed = async (owner: string) =>
    (await readStoredList<StoredEmployee>(owner, EMPLOYEES_STORE)).map(fromStoredEmployee);

const undoable = (owner: string, id: string, revert?: () => void) => {
    const queued: EnqueueOptions[] = [];
    enqueueUndoable((options) => (queued.push(options), () => {}), {
        message: 'Employee will be updated',
        failure: 'Failed to update employee',
        commit: () => Promise.resolve(),
        revert,
        pending: [{ employeeId: owner, store: EMPLOYEES_STORE, ids: [id] }],
    });
    return queued[0]!;
};

describe('employee pending undo changes', () => {
    it('keeps a pending deactivation and edit when the directory is refetched', async () => {
        const owner = 'employees-pending-edit';
        const server = [employee('a'), employee('b')];
        await serverSync(owner, server);
        void updateStoredEmployees(owner, (prev) => prev.map((e) => (e.id === 'a' ? { ...e, is_deleted: true } : e)));
        undoable(owner, 'a');
        void updateStoredEmployees(owner, (prev) => prev.map((e) => (e.id === 'b' ? { ...e, name: 'Renamed' } : e)));
        undoable(owner, 'b');
        await serverSync(owner, server);
        const list = await listed(owner);
        expect(list.find(({ id }) => id === 'a')?.is_deleted).toBe(true);
        expect(list.find(({ id }) => id === 'b')?.name).toBe('Renamed');
    });

    it('keeps a removed photo hidden and lets undo restore it', async () => {
        const owner = 'employees-pending-photo';
        const server = [employee('a', { avatar_url: 'photo.webp' })];
        await serverSync(owner, server);
        let reverted: Promise<void> | undefined;
        void updateStoredEmployees(owner, (prev) => prev.map((e) => ({ ...e, avatar_url: '' })));
        const toast = undoable(owner, 'a', () => {
            reverted = updateStoredEmployees(owner, (prev) => prev.map((e) => ({ ...e, avatar_url: 'photo.webp' })));
        });
        await serverSync(owner, server);
        expect((await listed(owner))[0]?.avatar_url).toBe('');
        toast.onUndo?.();
        await reverted;
        expect((await listed(owner))[0]?.avatar_url).toBe('photo.webp');
    });

    it('keeps a pending temp employee through a refetch and drops it on undo', async () => {
        const owner = 'employees-pending-create';
        await serverSync(owner, [employee('a')]);
        void updateStoredEmployees(owner, (prev) => [...prev, employee('temp_1', { is_pending: true })]);
        let reverted: Promise<void> | undefined;
        const toast = undoable(owner, 'temp_1', () => {
            reverted = updateStoredEmployees(owner, (prev) => prev.filter(({ id }) => id !== 'temp_1'));
        });
        await updateStoredEmployees(owner, () => [employee('a')]);
        expect((await listed(owner)).map(({ id }) => id)).toEqual(['a', 'temp_1']);
        toast.onUndo?.();
        await reverted;
        expect((await listed(owner)).map(({ id }) => id)).toEqual(['a']);
    });
});
