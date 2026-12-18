import { describe, it, expect, afterEach, vi } from 'vitest';
import { redis } from 'config/cache.config';
import { prisma } from 'config/database.config';
import { modifyLeave } from 'modules/timetables/leaves/leaves.service';
import { createCalendar } from 'util/office.util';
import { createEmployee, createScope } from '../fixtures';

let scope = createScope();
let leaveId: string | null = null;
let cacheKeys: string[] = [];
afterEach(async () => {
    vi.useRealTimers();
    if (leaveId) {
        await prisma.timetableLeave.delete({ where: { id: leaveId } }).catch(() => {});
        leaveId = null;
    }
    if (cacheKeys.length > 0) {
        await redis.del(...cacheKeys);
        cacheKeys = [];
    }
    await scope.cleanup();
    scope = createScope();
});

describe('reassigning a leave to a different employee', () => {
    it("clears the original owner's leave-conflict cache", async () => {
        vi.setSystemTime(new Date('2031-05-01T06:00:00.000Z'));
        const empA = await createEmployee(scope, 'Original leave owner');
        const empB = await createEmployee(scope, 'New leave owner');
        const date = new Date('2031-05-05T00:00:00.000Z');

        const leave = await prisma.timetableLeave.create({
            data: { employee_id: empA.id, note: 'test', status: 'LEAVE', date },
            select: { id: true },
        });
        leaveId = leave.id;
        cacheKeys = [`v1:timetables:calendar:item:leaves:${empA.id}`, `v1:timetables:calendar:item:leaves:${empB.id}`];

        const calBefore = await createCalendar();
        expect(await calBefore.isOnLeave(empA.id, date)).toBe(true);

        await modifyLeave(leave.id, { employee_id: empB.id, note: 'Reassigned test leave', date, status: 'LEAVE' });

        expect(await redis.get(cacheKeys[0]!)).toBeNull();

        const calAfter = await createCalendar();
        expect(await calAfter.isOnLeave(empA.id, date)).toBe(false);
    });
});
