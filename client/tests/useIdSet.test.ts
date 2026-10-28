import { describe, it, expect } from 'vitest';
import { addId, removeId, addManyIds, removeManyIds, toggleId, setIdPresence } from 'hooks/useIdSet';

describe('useIdSet transitions', () => {
    it('addId adds a single id', () => {
        const next = addId(new Set(), 'a');
        expect([...next]).toEqual(['a']);
    });

    it('addId on an already-present id returns the same Set reference (no-op re-render bailout)', () => {
        const prev = new Set(['a']);
        expect(addId(prev, 'a')).toBe(prev);
    });

    it('removeId removes a single id', () => {
        const next = removeId(new Set(['a', 'b']), 'a');
        expect([...next]).toEqual(['b']);
    });

    it('removeId on a missing id returns the same Set reference', () => {
        const prev = new Set(['a']);
        expect(removeId(prev, 'z')).toBe(prev);
    });

    it('addManyIds adds a batch of ids', () => {
        const next = addManyIds(new Set(['a']), ['b', 'c']);
        expect([...next].sort()).toEqual(['a', 'b', 'c']);
    });

    it('removeManyIds removes a batch of ids', () => {
        const next = removeManyIds(new Set(['a', 'b', 'c']), ['a', 'c']);
        expect([...next]).toEqual(['b']);
    });

    it('toggleId flips membership both ways', () => {
        const added = toggleId(new Set(), 'a');
        expect([...added]).toEqual(['a']);
        const removed = toggleId(added, 'a');
        expect([...removed]).toEqual([]);
    });

    it('setIdPresence sets membership explicitly and bails out when already matching', () => {
        const withA = setIdPresence(new Set(), 'a', true);
        expect([...withA]).toEqual(['a']);
        expect(setIdPresence(withA, 'a', true)).toBe(withA);
        const withoutA = setIdPresence(withA, 'a', false);
        expect([...withoutA]).toEqual([]);
    });
});
