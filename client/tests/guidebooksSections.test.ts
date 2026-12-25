import DynamicFormIcon from '@mui/icons-material/DynamicFormTwoTone';
import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import guidebooks from 'features/guidebooks/assets';
import { TABS as attendanceTabs } from 'features/attendance/layout/Main/AttendanceLayout.model';
import { buildGuides } from 'features/guidebooks/layout/Main/GuidebooksLayout.model';
import { getGuidebooksSections } from 'features/guidebooks/layout/Main/GuidebooksSections.model';

describe('guidebooks submodules', () => {
    it('uses the Attendance tab labels and icons for the separate Attendance guides', () => {
        expect(getGuidebooksSections('ATTENDANCE')).toEqual(
            attendanceTabs.map(({ id, label, icon }) => ({
                id,
                label,
                icon,
                file: `attendance-${id.toLowerCase()}.md`,
            })),
        );
    });

    it('uses the two-tone Dynamic Form icon for Chainlists/Forms', () => {
        expect(getGuidebooksSections('CHAINLISTS').find(({ id }) => id === 'FORMS')?.icon).toBe(DynamicFormIcon);
    });

    it('has an asset for every menu entry and a full guide for cards without submodules', () => {
        for (const guide of guidebooks) {
            const sections = getGuidebooksSections(guide.key);
            const files = sections.length ? sections.map(({ file }) => file) : [guide.file];
            expect(new Set(files).size).toBe(files.length);

            for (const file of files) {
                expect(file).toBeTruthy();
                const asset = new URL(`../src/features/guidebooks/assets/${file}`, import.meta.url);
                const content = readFileSync(asset, 'utf-8').trim();
                expect(content).not.toBe('');
                if (guide.type === 'changelog') expect(content.match(/^- /gm)).toHaveLength(guide.changes!);
            }
        }
    });

    it('keeps Basics and Changelog available with zero module permissions', () => {
        for (const permissions of [[], undefined]) {
            const guides = buildGuides(permissions);
            expect(guides.filter(({ type }) => type === 'basics').map(({ key }) => key)).toEqual([
                'account',
                'note',
                'engineering',
                'tips',
                'license',
            ]);
            expect(guides.filter(({ type }) => type === 'others')).toEqual([]);
            expect(guides.filter(({ type }) => type === 'changelog')).toHaveLength(8);
        }
    });

    it('only lists Others guides for modules the user can open', () => {
        const guides = buildGuides([
            { module: 'ATTENDANCE', type: 'READ' },
            { module: 'EMPLOYEES', type: 'WRITE' },
        ]);
        expect(guides.filter(({ type }) => type === 'others').map(({ key, count }) => [key, count])).toEqual([
            ['ATTENDANCE', 2],
            ['EMPLOYEES', 2],
        ]);
    });

    it('only lists Storage when Storage is switched on', () => {
        expect(
            buildGuides([{ module: 'STORAGE', type: 'WRITE', amount: 5 }])
                .filter(({ type }) => type === 'others')
                .map(({ key, count }) => [key, count]),
        ).toEqual([['STORAGE', 2]]);
        expect(buildGuides([]).map(({ key }) => key)).not.toContain('STORAGE');
    });

    it.each([
        ['ATTENDANCE', 'DEVICES'],
        ['CHECKLISTS', 'DELEGATED'],
    ] as const)('only shows %s/%s with write access', (module, id) => {
        expect(getGuidebooksSections(module, [{ module, type: 'READ' }]).map((section) => section.id)).not.toContain(
            id,
        );
        expect(getGuidebooksSections(module, [{ module, type: 'WRITE' }]).map((section) => section.id)).toContain(id);
        expect(getGuidebooksSections(module, [])).toEqual([]);
    });

    it('lists Checklists and Employees under Others and tracks their update dates', () => {
        for (const guide of guidebooks.filter(({ type }) => type !== 'changelog')) {
            const date =
                guide.key === 'license'
                    ? '25-12-2026'
                    : ['STORAGE', 'EMPLOYEES'].includes(guide.key)
                      ? '24-12-2026'
                      : '23-12-2026';
            expect(guide.date).toBe(date);
        }

        for (const key of ['CHECKLISTS', 'EMPLOYEES']) {
            expect(guidebooks.find((guide) => guide.key === key)?.type).toBe('others');
        }
    });
});
