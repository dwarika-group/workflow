import { describe, it, expect, afterEach, vi } from 'vitest';
import { prisma } from 'config/database.config';
import { run } from 'modules/checklists/repeating/repeating.job';
import { createManyTasksForBlueprint } from 'modules/checklists/repeating/repeating.model';
import { pickEmployees } from '../fixtures';

let repeatingId: string | null = null;
afterEach(async () => {
    vi.useRealTimers();
    if (repeatingId) {
        await prisma.checklistTask.deleteMany({ where: { repeating_id: repeatingId } });
        await prisma.checklistTaskRepeating.delete({ where: { id: repeatingId } });
        repeatingId = null;
    }
});

it('generates a monthly task on leap day and returns to the 31st in March', async () => {
    const [employee] = await pickEmployees(1);
    const rule = await prisma.checklistTaskRepeating.create({
        data: {
            doer_id: employee!.id,
            name: 'Monthly month-end task',
            frequency: 'MONTHLY',
            starts_at: new Date('2028-01-31T00:00:00Z'),
            updated_at: new Date('2028-01-30T00:00:00Z'),
        },
        select: { id: true },
    });
    repeatingId = rule.id;
    vi.setSystemTime(new Date('2028-03-31T06:00:00Z'));

    await run();

    const tasks = await prisma.checklistTask.findMany({
        where: { repeating_id: rule.id },
        orderBy: { planned_at: 'asc' },
    });
    expect(tasks.map(({ planned_at }) => planned_at.toISOString().slice(0, 10))).toEqual([
        '2028-01-31',
        '2028-02-29',
        '2028-03-31',
    ]);
});

describe('concurrent repeating task spawn', () => {
    it('two concurrent spawns for the same rule+day converge on a single task', async () => {
        const [emp] = await pickEmployees(1);
        const rule = await prisma.checklistTaskRepeating.create({
            data: {
                doer_id: emp!.id,
                name: `Test repeating race ${Date.now()}`,
                frequency: 'DAILY',
                starts_at: new Date(),
            },
            select: { id: true },
        });
        repeatingId = rule.id;

        const plannedAt = new Date('2030-01-01T00:00:00.000Z');
        const data = [
            {
                assigner_id: emp!.id,
                doer_id: emp!.id,
                repeating_id: rule.id,
                name: 'Test repeating race',
                priority: 'LOW' as const,
                planned_at: plannedAt,
            },
        ];

        const results = await Promise.allSettled([
            createManyTasksForBlueprint(data),
            createManyTasksForBlueprint(data),
        ]);
        expect(results.every((r) => r.status === 'fulfilled')).toBe(true);

        const tasks = await prisma.checklistTask.findMany({ where: { repeating_id: rule.id } });
        expect(tasks).toHaveLength(1);
    });
});
