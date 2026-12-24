import { describe, expect, it, vi } from 'vitest';
import { STORAGE_GB } from '../../server/src/util/storageLimits';
import { mapPermissions, PERMISSIONS } from 'providers/AuthProvider/AuthProvider.model';
import { MODULES } from 'routes/NavigationContext/NavigationContext.model';
import {
    MODULE_ORDER,
    normalizePermissionAmounts,
    ownerPermissions,
    storageAmountChoices,
    storageMaxGb,
} from 'features/employees/dialog/Main/EmployeeDialog.model';

vi.mock('providers/AuthProvider', async () => ({
    ...(await import('providers/AuthProvider/AuthProvider.model')),
    useMyPermissions: () => undefined,
    useOptionalAuthContext: () => null,
}));
vi.mock('providers/EmployeeProvider', async () => await import('providers/EmployeeProvider/EmployeeProvider.model'));
vi.mock('hooks/useProtectedFile', () => ({ fetchProtectedBlob: vi.fn() }));

const MAX_GB = 5;

describe('employee storage permission', () => {
    it('offers every whole GB from 1 GB up to the signed-in maximum', () => {
        expect(storageMaxGb(MAX_GB * STORAGE_GB)).toBe(MAX_GB);
        expect(storageMaxGb(undefined)).toBe(0);
        expect(storageAmountChoices(MAX_GB)).toEqual([
            { value: 1, label: '1 GB' },
            { value: 2, label: '2 GB' },
            { value: 3, label: '3 GB' },
            { value: 4, label: '4 GB' },
            { value: 5, label: '5 GB' },
        ]);
        expect(storageAmountChoices(3).map(({ value }) => value)).toEqual([1, 2, 3]);
    });

    it('gives System Owners Write everywhere and keeps the current Storage size', () => {
        expect(ownerPermissions(MAX_GB, []).find(({ module }) => module === 'STORAGE')?.amount).toBe(1);
        const permissions = ownerPermissions(MAX_GB, [{ module: 'STORAGE', type: 'WRITE', amount: 2 }]);
        expect(permissions.map(({ module }) => module)).toEqual(MODULE_ORDER);
        expect(permissions.every(({ type }) => type === 'WRITE')).toBe(true);
        expect(permissions.find(({ module }) => module === 'STORAGE')).toEqual({
            module: 'STORAGE',
            type: 'WRITE',
            amount: 2,
        });
        expect(permissions.filter(({ amount }) => amount !== undefined)).toHaveLength(1);
    });

    it('clamps a stored Storage size to the allowed options before saving', () => {
        expect(
            normalizePermissionAmounts(
                [
                    { module: 'CHECKLISTS', type: 'READ' },
                    { module: 'STORAGE', type: 'READ', amount: 30 },
                ],
                23,
            ),
        ).toEqual([
            { module: 'CHECKLISTS', type: 'READ' },
            { module: 'STORAGE', type: 'WRITE', amount: 23 },
        ]);
        expect(normalizePermissionAmounts([{ module: 'STORAGE', type: 'WRITE' }], MAX_GB)).toEqual([
            { module: 'STORAGE', type: 'WRITE', amount: 1 },
        ]);
    });

    it('keeps the Storage amount from the server and leaves it off other modules', () => {
        expect(
            mapPermissions([
                { module: 'STORAGE', status: 'WRITE', amount: 5 },
                { module: 'BROADCASTS', status: 'READ' },
            ]),
        ).toEqual([
            { module: 'STORAGE', type: 'WRITE', amount: 5 },
            { module: 'BROADCASTS', type: 'READ' },
        ]);
    });

    it('places Storage directly after Timetables in its own menu section', () => {
        const permissionIds = PERMISSIONS.map(({ id }) => id as string);
        expect(permissionIds.indexOf('STORAGE')).toBe(permissionIds.indexOf('TIMETABLES') + 1);
        const menuIds = MODULES.map(({ id }) => id as string);
        expect(menuIds.indexOf('STORAGE')).toBe(menuIds.indexOf('TIMETABLES') + 1);
        const groupOf = (id: string) => MODULES.find((m) => m.id === id)?.group;
        expect(groupOf('STORAGE')).not.toBe(groupOf('TIMETABLES'));
        expect(groupOf('STORAGE')).not.toBe(groupOf('GUIDEBOOKS'));
    });
});
