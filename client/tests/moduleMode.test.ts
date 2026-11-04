import { describe, it, expect } from 'vitest';
import { lockWriteActions, resolveModuleMode } from 'providers/AuthProvider/AuthProvider.model';
import type { Permission } from 'providers/AuthProvider/AuthProvider.types';

const access = (entries: [Permission['module'], Permission['type']][]): Permission[] =>
    entries.map(([module, type]) => ({ module, type }));

const saved = access([
    ['CHAINLISTS', 'WRITE'],
    ['CHECKLISTS', 'READ'],
    ['PIPELINES', 'WRITE'],
]);

describe('the mode a module shows while your own permission change can still be undone', () => {
    it('is the saved mode when nothing is waiting', () => {
        expect(resolveModuleMode(saved, null, 'CHAINLISTS')).toEqual({
            type: 'WRITE',
            isTemp: false,
            canWrite: true,
            writeLocked: false,
        });
    });

    it('previews Read straight away when Write is being taken away', () => {
        const pending = access([
            ['CHAINLISTS', 'READ'],
            ['CHECKLISTS', 'READ'],
            ['PIPELINES', 'WRITE'],
        ]);

        expect(resolveModuleMode(saved, pending, 'CHAINLISTS')).toEqual({
            type: 'READ',
            isTemp: true,
            canWrite: false,
            writeLocked: false,
        });
    });

    it('previews Write straight away, but locked, when Write is being given', () => {
        const pending = access([
            ['CHAINLISTS', 'WRITE'],
            ['CHECKLISTS', 'WRITE'],
            ['PIPELINES', 'WRITE'],
        ]);

        expect(resolveModuleMode(saved, pending, 'CHECKLISTS')).toEqual({
            type: 'WRITE',
            isTemp: true,
            canWrite: true,
            writeLocked: true,
        });
    });

    it('leaves the modules the change does not touch as they are', () => {
        const pending = access([
            ['CHAINLISTS', 'READ'],
            ['CHECKLISTS', 'READ'],
            ['PIPELINES', 'WRITE'],
        ]);

        expect(resolveModuleMode(saved, pending, 'PIPELINES')).toMatchObject({ isTemp: false, writeLocked: false });
        expect(resolveModuleMode(saved, pending, 'CHECKLISTS')).toMatchObject({ type: 'READ', isTemp: false });
    });

    it('keeps the loading behaviour of permissions that have not arrived yet', () => {
        expect(resolveModuleMode(undefined, null, 'CHAINLISTS')).toMatchObject({ canWrite: true, isTemp: false });
    });
});

describe('locking write actions in a menu', () => {
    const items = [
        { id: 'preview', label: 'Preview' },
        { id: 'modify', label: 'Modify' },
        { id: 'remove', label: 'Remove', disabled: false },
    ];

    it('changes nothing when the mode is not a locked preview', () => {
        expect(lockWriteActions(items, false, ['preview'])).toBe(items);
    });

    it('disables every write action and keeps the read ones usable', () => {
        expect(lockWriteActions(items, true, ['preview'])).toEqual([
            { id: 'preview', label: 'Preview' },
            { id: 'modify', label: 'Modify', disabled: true },
            { id: 'remove', label: 'Remove', disabled: true },
        ]);
    });
});
