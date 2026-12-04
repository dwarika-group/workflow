import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import guidebooks from 'features/guidebook/assets';
import { TABS as attendanceTabs } from 'features/attendance/layout/Main/AttendanceLayout.model';
import { buildGuides } from 'features/guidebook/layout/Main/GuidebookLayout.model';
import { getGuidebookSections } from 'features/guidebook/layout/Main/GuidebookSections.model';

describe('guidebook submodules', () => {
    it('uses the Attendance tab labels and icons for the separate Attendance guides', () => {
        expect(getGuidebookSections('ATTENDANCE')).toEqual(
            attendanceTabs.map((tab) => ({ ...tab, file: `attendance-${tab.id.toLowerCase()}.md` })),
        );
    });

    it('has an asset for every menu entry and a full guide for cards without submodules', () => {
        for (const guide of guidebooks) {
            const sections = getGuidebookSections(guide.key);
            const files = sections.length ? sections.map(({ file }) => file) : [guide.file];
            expect(new Set(files).size).toBe(files.length);

            for (const file of files) {
                expect(file).toBeTruthy();
                const asset = new URL(`../src/features/guidebook/assets/${file}`, import.meta.url);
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
                'settings',
                'account',
                'note',
            ]);
            expect(guides.filter(({ type }) => type === 'others')).toEqual([]);
            expect(guides.filter(({ type }) => type === 'changelog')).toHaveLength(5);
        }
    });

    it('only lists Others guides for modules the user can open', () => {
        const guides = buildGuides([
            { module: 'ATTENDANCE', type: 'READ' },
            { module: 'EMPLOYEES', type: 'WRITE' },
        ]);
        expect(guides.filter(({ type }) => type === 'others').map(({ key, count }) => [key, count])).toEqual([
            ['ATTENDANCE', 3],
            ['EMPLOYEES', 2],
        ]);
    });

    it('lists Checklists and Employees under Others and dates every guidebook December 4', () => {
        for (const guide of guidebooks.filter(({ type }) => type !== 'changelog')) {
            expect(guide.date).toBe('04-12-2026');
        }

        for (const key of ['CHECKLISTS', 'EMPLOYEES']) {
            expect(guidebooks.find((guide) => guide.key === key)?.type).toBe('others');
        }
    });
});
