import { expect, it } from 'vitest';
import { redis } from 'config/cache.config';
import { prisma } from 'config/database.config';
import { BROADCASTS_LIST_KEY, BROADCASTS_SEARCH_KEY } from 'modules/broadcasts/broadcasts.constants';
import { invalidateBroadcastLists } from 'modules/broadcasts/broadcasts.cache';
import {
    listBroadcasts,
    searchBroadcasts,
    withdrawBroadcast,
    discontinueBroadcast,
} from 'modules/broadcasts/broadcasts.service';
import { updateEmployee } from 'modules/employees/employees.service';
import { iList, iSearch } from 'modules/broadcasts/broadcasts.validation';
import { searchKeywords } from 'util/search.util';
import { createEmployee, createScope } from '../fixtures';

it('lists across years and searches quoted phrases, named recipients and dates with Redis invalidation', async () => {
    const scope = createScope();
    const sender = await createEmployee(scope, 'Broadcast author');
    const recipient = await createEmployee(scope, 'Broadcast recipient');
    try {
        await prisma.employee.update({
            where: { id: recipient.id },
            data: { designation: 'Shift Supervisor', department: 'Broadcast Operations' },
        });
        const scheduled = await prisma.broadcastMessage.create({
            data: {
                employee_id: sender.id,
                message: 'midnight drill: night shift 100% ready',
                created_at: new Date('2025-01-01T00:00:00Z'),
                scheduled_at: new Date('2031-03-09T20:00:00Z'),
                recipients: { create: { employee_id: recipient.id } },
            },
        });
        const sent = await prisma.broadcastMessage.create({
            data: {
                employee_id: sender.id,
                message: 'midnight drill: night delivery shift 100X ready',
                created_at: new Date('2025-01-02T00:00:00Z'),
                executed_at: new Date('2031-03-10T00:00:00Z'),
                recipients: { create: { employee_id: recipient.id } },
            },
        });
        await invalidateBroadcastLists();

        const fromFixtures = (broadcasts: { id: string }[]) =>
            broadcasts.filter(({ id }) => id === scheduled.id || id === sent.id).map(({ id }) => id);
        expect(fromFixtures((await listBroadcasts()).broadcasts)).toEqual([sent.id, scheduled.id]);
        expect(fromFixtures((await listBroadcasts(1, 'OLDEST')).broadcasts)).toEqual([scheduled.id, sent.id]);

        const query = '"night shift" missing';
        const matches = await searchBroadcasts(query, 1, 'scheduled');
        expect(matches.broadcasts).toMatchObject([
            { id: scheduled.id, employee_id: sender.id, broadcast: { recipient_ids: [recipient.id] } },
        ]);
        expect(matches.broadcasts[0]?.broadcast).not.toHaveProperty('recipients');
        expect((await searchBroadcasts('midnight drill night shift')).broadcasts.map(({ id }) => id)).toEqual([
            sent.id,
            scheduled.id,
        ]);
        expect((await searchBroadcasts('unknown "night shift')).broadcasts.map(({ id }) => id)).toEqual([scheduled.id]);
        expect((await searchBroadcasts('unknown 100%')).broadcasts.map(({ id }) => id)).toEqual([scheduled.id]);
        expect((await searchBroadcasts('""')).broadcasts).toEqual([]);
        expect((await searchBroadcasts(query, 1, 'sent')).broadcasts).toEqual([]);
        expect((await searchBroadcasts('"broadcast operations" 2025 "night shift"')).broadcasts).toHaveLength(2);

        const searchKey = BROADCASTS_SEARCH_KEY('scheduled', 'NEWEST', searchKeywords(query));
        expect(await redis.exists(searchKey)).toBe(1);
        expect(await redis.exists(BROADCASTS_LIST_KEY('NEWEST'))).toBe(1);

        expect((await searchBroadcasts('supervisor', 1, 'scheduled')).broadcasts).toHaveLength(1);
        await updateEmployee(recipient.id, { designation: 'Night Coordinator' }, true);
        expect((await searchBroadcasts('supervisor', 1, 'scheduled')).broadcasts).toEqual([]);
        expect(await redis.exists(searchKey)).toBe(0);

        const updatedQuery = 'coordinator missing';
        expect((await searchBroadcasts(updatedQuery, 1, 'scheduled')).broadcasts).toHaveLength(1);
        expect(await withdrawBroadcast(scheduled.id)).toBe(true);
        expect(await redis.exists(BROADCASTS_LIST_KEY('NEWEST'))).toBe(0);
        expect((await searchBroadcasts(query, 1, 'scheduled')).broadcasts).toEqual([]);
        expect((await searchBroadcasts(updatedQuery, 1, 'scheduled')).broadcasts).toEqual([]);
        expect(await withdrawBroadcast(scheduled.id)).toBe(false);
        await expect(withdrawBroadcast(sent.id)).rejects.toMatchObject({ code: 409 });
        await expect(discontinueBroadcast(scheduled.id)).rejects.toMatchObject({
            code: 404,
            message: 'Broadcast no longer exists.',
        });
        await expect(discontinueBroadcast(sent.id)).rejects.toMatchObject({
            code: 409,
            message: 'Broadcast is not repeating.',
            data: { id: sent.id },
        });
    } finally {
        await prisma.broadcastMessage.deleteMany({ where: { employee_id: sender.id } });
        await invalidateBroadcastLists();
        await scope.cleanup();
    }
});

it('rejects the removed year query parameter on both Broadcast endpoints', () => {
    expect(iList.schema.safeParse({ year: '2026' }).success).toBe(false);
    expect(iSearch.schema.safeParse({ q: '2026', year: '2026' }).success).toBe(false);
    expect(iSearch.schema.safeParse({ q: '2026' }).success).toBe(true);
});
