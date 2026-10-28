import { describe, it, expect } from 'vitest';
import { getRememberedExpanded, rememberExpanded } from 'utils/expandedMemory';

describe('expandedMemory', () => {
    it('knows nothing about a card that was never remembered', () => {
        expect(getRememberedExpanded('owner-a', 'blueprint', 'never-seen')).toBeUndefined();
    });

    it('remembers both expanded and collapsed, so a remounted card starts in the right state', () => {
        rememberExpanded('owner-a', 'blueprint', 'bp-1', true);
        rememberExpanded('owner-a', 'blueprint', 'bp-2', false);

        expect(getRememberedExpanded('owner-a', 'blueprint', 'bp-1')).toBe(true);
        expect(getRememberedExpanded('owner-a', 'blueprint', 'bp-2')).toBe(false);
    });

    it('keeps the latest value when a card is toggled again', () => {
        rememberExpanded('owner-a', 'workspace-task', 't-1', true);
        rememberExpanded('owner-a', 'workspace-task', 't-1', false);

        expect(getRememberedExpanded('owner-a', 'workspace-task', 't-1')).toBe(false);
    });

    it('keeps owners, scopes and ids apart', () => {
        rememberExpanded('owner-a', 'blueprint', 'same-id', true);

        expect(getRememberedExpanded('owner-b', 'blueprint', 'same-id')).toBeUndefined();
        expect(getRememberedExpanded('owner-a', 'workspace-task', 'same-id')).toBeUndefined();
        expect(getRememberedExpanded('owner-a', 'blueprint', 'other-id')).toBeUndefined();
    });
});
