import { describe, it, expect } from 'vitest';
import { shouldMountModule } from 'routes/NavigationContext/moduleMounting';
import { heldModulesOf, restoreDestination } from 'providers/ToastProvider/ToastProvider.model';

describe('which modules stay mounted', () => {
    it('mounts the module that is open', () => {
        expect(shouldMountModule('CHAINLISTS', 'CHAINLISTS', [])).toBe(true);
    });

    it('unmounts any other module once you leave it', () => {
        expect(shouldMountModule('PIPELINES', 'CHAINLISTS', [])).toBe(false);
        expect(shouldMountModule('GUIDEBOOKS', 'CHAINLISTS', [])).toBe(false);
    });

    it('keeps Employees and Timetables mounted whatever is open', () => {
        expect(shouldMountModule('EMPLOYEES', 'CHAINLISTS', [])).toBe(true);
        expect(shouldMountModule('TIMETABLES', 'PIPELINES', [])).toBe(true);
    });

    it('keeps a module you left mounted while one of its undo countdowns is running', () => {
        expect(shouldMountModule('PIPELINES', 'CHAINLISTS', ['PIPELINES'])).toBe(true);
        expect(shouldMountModule('CHECKLISTS', 'CHAINLISTS', ['PIPELINES'])).toBe(false);
    });
});

describe('undo countdowns holding modules', () => {
    it('lists each module once, however many countdowns it has', () => {
        expect(heldModulesOf({ a: 'PIPELINES', b: 'PIPELINES', c: 'CHECKLISTS' })).toEqual(['PIPELINES', 'CHECKLISTS']);
        expect(heldModulesOf({})).toEqual([]);
    });
});

describe('where Undo or a refused save takes you', () => {
    it('goes back to the module the form belongs to when you are elsewhere', () => {
        expect(restoreDestination('PIPELINES', 'CHAINLISTS')).toBe('PIPELINES');
    });

    it('stays put when you are already in that module', () => {
        expect(restoreDestination('PIPELINES', 'PIPELINES')).toBeNull();
    });

    it('stays put when the toast does not belong to a module', () => {
        expect(restoreDestination(undefined, 'CHAINLISTS')).toBeNull();
    });
});
