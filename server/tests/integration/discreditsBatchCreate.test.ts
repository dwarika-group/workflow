import { describe, it, expect, afterEach } from 'vitest';
import { prisma } from 'config/database.config';
import { createDiscredits } from 'modules/performance/discredits/discredits.service';
import { pickEmployees } from '../fixtures';

const NOTE = `batch test ${Date.now()}`;
afterEach(async () => {
    await prisma.performanceDiscredit.deleteMany({ where: { note: NOTE } });
});

describe('creating discredits in a batch', () => {
    it('creates all rows in one call', async () => {
        const [e1, e2] = await pickEmployees(2);
        const created = await createDiscredits(
            [
                { deductee_id: e1!.id, note: NOTE, points: 5 },
                { deductee_id: e2!.id, note: NOTE, points: 3 },
            ],
            e1!.id,
        );
        expect(created).toHaveLength(2);
        expect(created.map((d) => d.points).sort()).toEqual([3, 5]);
    });

    it('rolls back the whole batch if one employee is invalid', async () => {
        const [e1] = await pickEmployees(1);
        await expect(
            createDiscredits(
                [
                    { deductee_id: e1!.id, note: NOTE, points: 1 },
                    { deductee_id: 'nonexistent-employee-id', note: NOTE, points: 1 },
                ],
                e1!.id,
            ),
        ).rejects.toThrow();

        const rows = await prisma.performanceDiscredit.findMany({ where: { note: NOTE } });
        expect(rows).toHaveLength(0);
    });
});
