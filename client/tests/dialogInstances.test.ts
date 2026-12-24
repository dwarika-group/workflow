import { describe, expect, it } from 'vitest';
import {
    closeInstance,
    nextDialogId,
    openInstance,
    removeInstance,
    updateInstances,
} from 'components/Dialog/instances';

describe('dialog instances', () => {
    it('gives every open a new instance with a unique id and keeps earlier ones as they were', () => {
        const first = nextDialogId();
        const second = nextDialogId();
        const instances = openInstance(openInstance([], first, { name: 'A' }), second, { name: 'B' });

        expect(first).not.toBe(second);
        expect(instances).toEqual([
            { id: first, data: { name: 'A' }, isOpen: true },
            { id: second, data: { name: 'B' }, isOpen: true },
        ]);
    });

    it('closes only the chosen instance and removes it after its exit', () => {
        const opened = openInstance(openInstance([], 'one', 1), 'two', 2);
        const closed = closeInstance(opened, 'two');

        expect(closed).toEqual([
            { id: 'one', data: 1, isOpen: true },
            { id: 'two', data: 2, isOpen: false },
        ]);
        expect(closeInstance(closed, 'two')).toBe(closed);
        expect(removeInstance(closed, 'two')).toEqual([{ id: 'one', data: 1, isOpen: true }]);
    });

    it('applies a live change only to the instances it matches', () => {
        const opened = openInstance(openInstance([], 'one', { id: 'a', remarks: 'old' }), 'two', {
            id: 'b',
            remarks: 'old',
        });
        const updated = updateInstances(opened, (data) => (data.id === 'a' ? { ...data, remarks: 'new' } : data));

        expect(updated.map((instance) => instance.data.remarks)).toEqual(['new', 'old']);
        expect(updated[1]).toBe(opened[1]);
        expect(updateInstances(opened, (data) => data)).toBe(opened);
    });
});
