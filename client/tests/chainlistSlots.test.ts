import { beforeEach, describe, expect, it, vi } from 'vitest';
import {
    forgetChainlistProject,
    keepChainlistSlots,
    restoreChainlistSlots,
    setChainlistSlot,
} from 'features/chainlists/shared/utility/slots';

const store = new Map<string, string>();
const setItem = vi.fn((key: string, value: string) => void store.set(key, value));

beforeEach(() => {
    store.clear();
    setItem.mockClear();
    vi.stubGlobal('localStorage', {
        getItem: (key: string) => store.get(key) ?? null,
        setItem,
        removeItem: (key: string) => void store.delete(key),
    });
});

const savedRecord = () => {
    const [value] = [...store.values()];
    return value === undefined ? undefined : (JSON.parse(value) as Record<string, string>);
};

describe('restoreChainlistSlots', () => {
    it('returns the saved projects in tab order', () => {
        setChainlistSlot('e1', 0, 'A');
        setChainlistSlot('e1', 1, 'B');
        expect(restoreChainlistSlots('e1', 3)).toEqual(['A', 'B']);
    });

    it('compacts a record saved under the old slot numbers, so no stale key survives', () => {
        setChainlistSlot('e1', 1, 'B');
        setChainlistSlot('e1', 2, 'C');
        expect(restoreChainlistSlots('e1', 3)).toEqual(['B', 'C']);
        expect(savedRecord()).toEqual({ 0: 'B', 1: 'C' });
    });

    it('does not rewrite a record that is already compact', () => {
        setChainlistSlot('e1', 0, 'A');
        setChainlistSlot('e1', 1, 'B');
        setItem.mockClear();
        restoreChainlistSlots('e1', 3);
        expect(setItem).not.toHaveBeenCalled();
    });

    it('keeps only as many tabs as are allowed', () => {
        ['A', 'B', 'C', 'D'].forEach((id, position) => setChainlistSlot('e1', position, id));
        expect(restoreChainlistSlots('e1', 3)).toEqual(['A', 'B', 'C']);
        expect(savedRecord()).toEqual({ 0: 'A', 1: 'B', 2: 'C' });
    });

    it('returns nothing and writes nothing when nothing was saved', () => {
        expect(restoreChainlistSlots('e1', 3)).toEqual([]);
        expect(setItem).not.toHaveBeenCalled();
    });
});

describe('setChainlistSlot', () => {
    it('forgets a tab when its project is closed', () => {
        setChainlistSlot('e1', 0, 'A');
        setChainlistSlot('e1', 1, 'B');
        setChainlistSlot('e1', 0, null);
        expect(savedRecord()).toEqual({ 1: 'B' });
    });
});

describe('saving a project to a tab', () => {
    it('never keeps the same project under two tabs', () => {
        setChainlistSlot('e1', 0, 'A');
        setChainlistSlot('e1', 2, 'B');
        setChainlistSlot('e1', 1, 'B');
        expect(savedRecord()).toEqual({ 0: 'A', 1: 'B' });
    });
});

describe('forgetChainlistProject', () => {
    it('drops every tab saved for a project that cannot be opened any more', () => {
        setChainlistSlot('e1', 0, 'A');
        setChainlistSlot('e1', 1, 'B');
        forgetChainlistProject('e1', 'A');
        expect(savedRecord()).toEqual({ 1: 'B' });
        expect(restoreChainlistSlots('e1', 3)).toEqual(['B']);
    });

    it('drops it even while the module is closed', () => {
        setChainlistSlot('e1', 0, 'A');
        keepChainlistSlots(true);
        forgetChainlistProject('e1', 'A');
        keepChainlistSlots(false);
        expect(savedRecord()).toEqual({});
    });

    it('writes nothing when the project was not saved', () => {
        setChainlistSlot('e1', 0, 'A');
        setItem.mockClear();
        forgetChainlistProject('e1', 'Z');
        expect(setItem).not.toHaveBeenCalled();
    });
});
