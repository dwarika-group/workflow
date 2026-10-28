import { describe, it, expect, afterEach } from 'vitest';
import { prisma } from 'config/database.config';
import {
    runTransaction,
    createLeaveRow,
    updateManyLeaveStatus,
    deleteManyLeaves,
    findLeavesByIds,
} from 'modules/timetables/leaves/leaves.model';
import { purgeLeavesByDate } from 'modules/timetables/leaves/leaves.service';
import { pickEmployees } from '../fixtures';

const createdIds: string[] = [];
afterEach(async () => {
    if (createdIds.length > 0) await prisma.timetableLeave.deleteMany({ where: { id: { in: createdIds } } });
    createdIds.length = 0;
});

describe('leave purge atomicity', () => {
    it('rolls back the status conversion if the paired purge in the same transaction fails', async () => {
        const [emp] = await pickEmployees(1);
        const leave = await createLeaveRow({
            employee_id: emp!.id,
            note: 'atomicity test leave',
            date: new Date(`2026-01-01T00:00:00.000Z`),
            status: 'LEAVE',
        });
        createdIds.push(leave.id);

        await expect(
            runTransaction(async (tx) => {
                await updateManyLeaveStatus([leave.id], 'HALF_DAY', tx);
                await deleteManyLeaves(['nonexistent-forces-nothing'], tx);
                throw new Error('forced failure to prove atomicity');
            }),
        ).rejects.toThrow('forced failure');

        const [after] = await findLeavesByIds([leave.id]);
        expect(after!.status).toBe('LEAVE');
    });

    it('purgeLeavesByDate converts overlapping LEAVE and purges overlapping HALF_DAY in one call', async () => {
        const [emp] = await pickEmployees(1);
        const date = '2099-02-14';
        const toConvert = await createLeaveRow({
            employee_id: emp!.id,
            note: 'to be converted',
            date: new Date(`${date}T00:00:00.000Z`),
            status: 'LEAVE',
        });
        const toPurge = await createLeaveRow({
            employee_id: emp!.id,
            note: 'to be purged',
            date: new Date(`${date}T00:00:00.000Z`),
            status: 'HALF_DAY',
        });
        createdIds.push(toConvert.id, toPurge.id);

        const result = await purgeLeavesByDate(date, 'HALF_DAY');

        expect(result.converted.map((l) => l.id)).toContain(toConvert.id);
        expect(result.purged.map((l) => l.id)).toContain(toPurge.id);

        const remaining = await prisma.timetableLeave.findUnique({ where: { id: toPurge.id } });
        expect(remaining).toBeNull();
        const converted = await prisma.timetableLeave.findUnique({ where: { id: toConvert.id } });
        expect(converted!.status).toBe('HALF_DAY');
    });
});
