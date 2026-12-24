import { afterEach, describe, expect, it } from 'vitest';
import { prisma } from 'config/database.config';
import { redis } from 'config/cache.config';
import { redisRecord } from 'config/redisRecord.config';
import { BROADCAST_ITEM_KEY, BROADCASTS_LIST_KEY } from 'modules/broadcasts/broadcasts.constants';
import { createBroadcast, discontinueBroadcast, listBroadcasts } from 'modules/broadcasts/broadcasts.service';
import { createEmployee, createScope } from '../fixtures';

let scope = createScope();

afterEach(async () => {
    await prisma.broadcastMessage.deleteMany({ where: { employee_id: { in: scope.employeeIds } } });
    await scope.cleanup();
    scope = createScope();
});

const cachedItem = async (id: string) =>
    JSON.parse((await redisRecord.get(BROADCAST_ITEM_KEY(id)))!) as { broadcast: Record<string, unknown> };

describe('broadcast cache', () => {
    it('caches a new broadcast and refreshes it in place when its repeat is discontinued', async () => {
        const author = await createEmployee(scope, 'broadcast cache');
        await listBroadcasts();
        expect(await redis.exists(BROADCASTS_LIST_KEY('scheduled', 'NEW'))).toBe(1);

        const scheduledAt = new Date();
        scheduledAt.setUTCFullYear(scheduledAt.getUTCFullYear() + 1, 0, 5);
        const created = await createBroadcast(author.id, {
            message: 'broadcast cache test message that is long enough to pass validation',
            recipients: [],
            cc_family: false,
            scheduled_at: scheduledAt,
            frequency: 'DAILY',
        });
        expect(await redis.exists(BROADCASTS_LIST_KEY('scheduled', 'NEW'))).toBe(0);
        expect((await cachedItem(created.id)).broadcast).toMatchObject({ frequency: 'DAILY' });

        expect((await listBroadcasts()).broadcasts.map(({ id }) => id)).toContain(created.id);
        await discontinueBroadcast(created.id);
        expect(await redis.exists(BROADCASTS_LIST_KEY('scheduled', 'NEW'))).toBe(1);
        expect((await cachedItem(created.id)).broadcast).not.toHaveProperty('frequency');
    });
});
