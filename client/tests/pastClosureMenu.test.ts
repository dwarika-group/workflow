import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { ClosureItem } from 'features/timetables/shared/utility/types';
import type { OfficeItemRecordProps } from 'features/timetables/office/record/OfficeItemRecord.types';

const access = vi.hoisted(() => ({ writeLocked: false }));

vi.mock('components', () => ({
    OptionMenu: () => null,
    formatShortDate: (date: string) => date,
    DialogInstances: () => null,
    useDialog: () => ({ instances: [], open: () => '', close: () => {}, update: () => {} }),
}));
vi.mock('providers/AuthProvider', () => ({ useModuleMode: () => access }));
vi.mock('providers/EmployeeProvider', () => ({ useEmployeeContext: () => ({ getEmployeeById: () => undefined }) }));
vi.mock('features/timetables/shared/series/TimetableItem', () => ({
    TimetableItem: ({ id, disabled }: { id: string; disabled: boolean }) => createElement('button', { id, disabled }),
}));
vi.mock('features/timetables/shared/series', () => ({
    TimetableGrid: ({
        items,
        renderItem,
    }: {
        items: ClosureItem[];
        renderItem: (item: ClosureItem, index: number) => unknown;
    }) => items.map(renderItem),
    WithdrawConfirmDialog: () => null,
    MODIFY_WITHDRAW_ACTIONS_MENU: [],
    useTimetableMenu: () => ({ menu: null }),
}));

import { OfficeItemRecord } from 'features/timetables/office/record/OfficeItemRecord';

const closure = (id: string, date: string, status: ClosureItem['status'] = 'CLOSED'): ClosureItem => ({
    id,
    employee_id: 'employee',
    date,
    status,
    note: 'Office maintenance',
});

const render = (props: Partial<OfficeItemRecordProps> = {}) =>
    renderToStaticMarkup(
        createElement(OfficeItemRecord, {
            items: [closure('past', '2026-11-17'), closure('today', '2026-11-18'), closure('future', '2026-11-19')],
            canWrite: true,
            onModify: vi.fn(),
            onRemove: vi.fn(),
            ...props,
        }),
    );

beforeEach(() => {
    vi.useFakeTimers();
    vi.setSystemTime(new Date('2026-11-18T18:29:59.000Z'));
    access.writeLocked = false;
});
afterEach(() => vi.useRealTimers());

describe('past closure options', () => {
    it.each(['CLOSED', 'HALF_DAY'] as const)(
        'disables past %s options while today and future stay enabled',
        (status) => {
            const html = render({
                items: [
                    closure('past', '2026-11-17', status),
                    closure('today', '2026-11-18', status),
                    closure('future', '2026-11-19', status),
                ],
            });
            expect(html).toContain('<button id="past" disabled="">');
            expect(html).toContain('<button id="today">');
            expect(html).toContain('<button id="future">');
        },
    );

    it('uses the configured timezone when the local date crosses midnight before UTC does', () => {
        vi.setSystemTime(new Date('2026-11-18T18:30:00.000Z'));
        const html = render();
        expect(html).toContain('<button id="today" disabled="">');
        expect(html).toContain('<button id="future">');
    });

    it('preserves the module write lock for current dates', () => {
        access.writeLocked = true;
        expect(render()).toContain('<button id="today" disabled="">');
    });

    it.each([{ canWrite: false }, { pendingAddIds: new Set(['today']) }])(
        'preserves existing permission and pending locks: %j',
        (props) => {
            expect(render(props)).toContain('<button id="today" disabled="">');
        },
    );
});
