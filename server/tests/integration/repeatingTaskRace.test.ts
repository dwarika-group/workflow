import { describe, it, expect, afterEach } from 'vitest';
import { prisma } from 'config/database.config';
import { createManyTasksForBlueprint } from 'modules/checklists/repeating/repeating.model';
import { pickEmployees } from '../fixtures';

let repeatingId: string | null = null;
afterEach(async () => {
    if (repeatingId) {
        await prisma.checklistTask.deleteMany({ where: { repeating_id: repeatingId } });
        await prisma.checklistTaskRepeating.delete({ where: { id: repeatingId } });
        repeatingId = null;
    }
});

describe('concurrent repeating task spawn', () => {
    it('two concurrent spawns for the same rule+day converge on a single task', async () => {
        const [emp] = await pickEmployees(1);
        const rule = await prisma.checklistTaskRepeating.create({
            data: { doer_id: emp!.id, name: `Test repeating race ${Date.now()}`, frequency: 'DAILY', starts_at: new Date() },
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

        const results = await Promise.allSettled([createManyTasksForBlueprint(data), createManyTasksForBlueprint(data)]);
        expect(results.every((r) => r.status === 'fulfilled')).toBe(true);

        const tasks = await prisma.checklistTask.findMany({ where: { repeating_id: rule.id } });
        expect(tasks).toHaveLength(1);
    });
});
