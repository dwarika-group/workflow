import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { LeaveItem } from 'features/timetables/shared/utility/types';
import type { LeaveItemRecordProps } from 'features/timetables/leave/record/LeaveItemRecord.types';

vi.mock('components', () => ({
    OptionMenu: () => null,
    DialogInstances: () => null,
    useDialog: () => ({ instances: [], open: () => '', close: () => {}, update: () => {} }),
}));
vi.mock('features/timetables/shared/series/EmployeeTimetableItem', () => ({
    EmployeeTimetableItem: ({ item, disabled }: { item: LeaveItem; disabled: boolean }) =>
        createElement('button', { id: item.id, disabled }),
}));
vi.mock('features/timetables/shared/series', () => ({
    TimetableGrid: ({
        items,
        renderItem,
    }: {
        items: LeaveItem[];
        renderItem: (item: LeaveItem, index: number) => unknown;
    }) => items.map(renderItem),
    WithdrawConfirmDialog: () => null,
    MODIFY_WITHDRAW_ACTIONS_MENU: [],
    useTimetableMenu: () => ({ menu: null }),
}));

import { LeaveItemRecord } from 'features/timetables/leave/record/LeaveItemRecord';

const leave = (id: string, date: string, status: LeaveItem['status'] = 'LEAVE'): LeaveItem => ({
    id,
    date,
    status,
    note: 'Annual leave',
    employee_id: 'employee',
});

const render = (props: Partial<LeaveItemRecordProps> = {}) =>
    renderToStaticMarkup(
        createElement(LeaveItemRecord, {
            items: [leave('past', '2026-11-17'), leave('today', '2026-11-18'), leave('future', '2026-11-19')],
            canWrite: true,
            onModify: vi.fn(),
            onRemove: vi.fn(),
            ...props,
        }),
    );

beforeEach(() => {
    vi.useFakeTimers();
    vi.setSystemTime(new Date('2026-11-18T18:29:59.000Z'));
});
afterEach(() => vi.useRealTimers());

describe('past leave options', () => {
    it.each(['LEAVE', 'HALF_DAY', 'ON_DUTY'] as const)(
        'disables past %s options while today and future stay enabled',
        (status) => {
            const html = render({
                items: [
                    leave('past', '2026-11-17', status),
                    leave('today', '2026-11-18', status),
                    leave('future', '2026-11-19', status),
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

    it('allows read access users to manage only their own current or future leave', () => {
        const html = render({
            canWrite: false,
            ownEmployeeId: 'employee',
            items: [
                leave('past', '2026-11-17'),
                leave('today', '2026-11-18'),
                leave('future', '2026-11-19'),
                { ...leave('other', '2026-11-19'), employee_id: 'someone-else' },
            ],
        });
        expect(html).toContain('<button id="past" disabled="">');
        expect(html).toContain('<button id="today">');
        expect(html).toContain('<button id="future">');
        expect(html).toContain('<button id="other" disabled="">');
    });

    it.each([
        { canWrite: false },
        { writeLocked: true },
        { pendingAddIds: new Set(['today']) },
        { pendingWithdrawIds: new Set(['today']) },
    ])('preserves existing permission and pending locks: %j', (props) => {
        expect(render(props)).toContain('<button id="today" disabled="">');
    });
});
