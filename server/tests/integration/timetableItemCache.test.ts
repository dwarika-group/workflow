import { afterEach, describe, expect, it } from 'vitest';
import { prisma } from 'config/database.config';
import { redis } from 'config/cache.config';
import { redisRecord } from 'config/redisRecord.config';
import { invalidateLeave } from 'util/office.util';
import { createLeaves, deleteLeave, fetchLeaves, modifyLeave } from 'modules/timetables/leaves/leaves.service';
import { LEAVE_ITEM_KEY, LEAVES_LIST_KEY } from 'modules/timetables/leaves/leaves.constants';
import { pickEmployees } from '../fixtures';

const createdIds: string[] = [];

afterEach(async () => {
    const rows = await prisma.timetableLeave.findMany({ where: { id: { in: createdIds } } });
    await prisma.timetableLeave.deleteMany({ where: { id: { in: createdIds } } });
    await Promise.all(rows.map(({ employee_id }) => invalidateLeave(employee_id)));
    createdIds.length = 0;
});

const soon = () => {
    const date = new Date();
    date.setUTCHours(0, 0, 0, 0);
    date.setUTCDate(date.getUTCDate() + 3);
    return date;
};

describe('timetable item cache', () => {
    it('caches each leave, refreshes it in place, and withdraws once', async () => {
        const [employee] = await pickEmployees(1);
        const note = `item cache leave ${Date.now()}`;
        const [leave] = await createLeaves([{ employee_id: employee!.id, note, date: soon(), status: 'ON_DUTY' }]);
        createdIds.push(leave!.id);
        expect(JSON.parse((await redisRecord.get(LEAVE_ITEM_KEY(leave!.id)))!)).toMatchObject({ note });

        await fetchLeaves(1, 'NEWEST');
        expect(await redis.exists(LEAVES_LIST_KEY('NEWEST'))).toBe(1);

        await modifyLeave(leave!.id, {
            employee_id: employee!.id,
            note: `${note} edited`,
            date: soon(),
            status: 'ON_DUTY',
        });
        expect(await redis.exists(LEAVES_LIST_KEY('NEWEST'))).toBe(1);
        expect(JSON.parse((await redisRecord.get(LEAVE_ITEM_KEY(leave!.id)))!)).toMatchObject({
            note: `${note} edited`,
        });

        expect(await deleteLeave(leave!.id)).toBe(true);
        expect(await redis.exists(LEAVE_ITEM_KEY(leave!.id))).toBe(0);
        expect(await redis.exists(LEAVES_LIST_KEY('NEWEST'))).toBe(0);
        expect(await deleteLeave(leave!.id)).toBe(false);
        await expect(
            modifyLeave(leave!.id, { employee_id: employee!.id, note, date: soon(), status: 'ON_DUTY' }),
        ).rejects.toMatchObject({ code: 404, message: 'Leave no longer exists.' });
    });
});
