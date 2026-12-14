import { expect, it } from 'vitest';
import { matchesBroadcast, orderBroadcasts } from 'features/broadcasts/layout/Main/BroadcastLayout.model';
import type { BroadcastItemData } from 'features/broadcasts/series/Main/BroadcastItem.types';
import type { Employee } from 'providers/EmployeeProvider';
import { searchKeywords } from 'utils/searchKeywords';

const people = new Map<string, Employee>([
    ['sender', { id: 'sender', name: 'John Doe' } as Employee],
    [
        'recipient',
        { id: 'recipient', name: 'Jane Doe', designation: 'Supervisor', department: 'Night Operations' } as Employee,
    ],
]);
const item: BroadcastItemData = {
    id: 'broadcast',
    employee_id: 'sender',
    broadcast: {
        is_scheduled: false,
        message: 'Prepare for night shift',
        recipient_ids: ['recipient'],
        cc_family: false,
        created_at: '2025-02-01T12:00:00Z',
        scheduled_at: '2030-08-08T12:00:00Z',
        executed_at: '2031-03-10T12:00:00Z',
    },
};

it('matches local updates with the same phrase, person and date terms as the search API', () => {
    const matches = (query: string) => matchesBroadcast(item, searchKeywords(query), (id) => people.get(id));

    expect(matches('"night shift" supervisor 2025 August Monday 03')).toBe(true);
    expect(matches('John "night operations')).toBe(true);
    expect(matches('"shift night" supervisor')).toBe(true);
    expect(matches('"shift night"')).toBe(false);
    expect(matches('"" 2032')).toBe(false);
    expect(matches('john supervisor unknown')).toBe(true);
});

it('orders loaded and live rows across years without duplicates', () => {
    const older = { ...item, id: 'older', broadcast: { ...item.broadcast, executed_at: '2024-11-11T12:00:00Z' } };
    expect(orderBroadcasts([item, older, item], { order: 'OLDEST' }).map(({ id }) => id)).toEqual([
        'older',
        'broadcast',
    ]);
});
