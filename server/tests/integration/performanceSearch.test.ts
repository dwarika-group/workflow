import { expect, it } from 'vitest';
import { prisma } from 'config/database.config';
import {
    createDiscredits,
    listDiscredits,
    searchDiscredits,
    modifyDiscredit,
} from 'modules/performance/discredits/discredits.service';
import { invalidateDisputes, listDisputes, searchDisputes } from 'modules/performance/disputes/disputes.service';
import { createEmployee, createScope } from '../fixtures';
import { PAGINATION_MAX } from 'config/env.config';

it('shares phrase parsing, searches names and dates, and sorts and paginates both Performance lists', async () => {
    const scope = createScope();
    const deductee = await createEmployee(scope, 'Report subject');
    const issuer = await createEmployee(scope, 'John Doe');
    const start = new Date('2031-03-10T00:00:00Z');
    const end = new Date('2031-03-12T00:00:00Z');
    const days = [start, new Date('2031-03-11T00:00:00Z'), end];
    const labels = ['night shift complete', 'night delivery shift', 'night shift follow-up'];
    try {
        for (const [index, day] of days.entries()) {
            await prisma.checklistTask.create({
                data: { assigner_id: deductee.id, doer_id: issuer.id, planned_at: day, name: labels[index]! },
            });
        }
        const credits = await createDiscredits(
            labels.map((note) => ({ deductee_id: deductee.id, note, points: -5 })),
            issuer.id,
        );
        for (const [index, credit] of credits.entries()) {
            await prisma.performanceDiscredit.update({ where: { id: credit.id }, data: { created_at: days[index] } });
        }

        const oldest = await listDiscredits(deductee.id, 1, 'OLDEST');
        expect(oldest.discredits[0]).toMatchObject({
            note: labels[0],
            deductor_id: issuer.id,
            deductee_id: deductee.id,
        });
        expect(oldest.discredits[0]).not.toHaveProperty('employee');
        expect((await listDiscredits(deductee.id, 1, 'NEWEST')).discredits[0]?.note).toBe(labels[2]);
        expect(oldest.discredits).toHaveLength(Math.min(3, PAGINATION_MAX));
        if (PAGINATION_MAX === 2)
            expect((await listDiscredits(deductee.id, 2, 'OLDEST')).discredits[0]?.note).toBe(labels[2]);
        expect(
            (await searchDiscredits(deductee.id, '"john doe" monday March 2031 "night shift"', 1, 'NEWEST')).discredits,
        ).toHaveLength(Math.min(3, PAGINATION_MAX));
        expect((await searchDiscredits(deductee.id, 'unknown "night shift', 1, 'NEWEST')).discredits).toHaveLength(
            Math.min(2, PAGINATION_MAX),
        );
        expect((await searchDiscredits(deductee.id, '""', 1, 'NEWEST')).discredits).toHaveLength(0);
        await modifyDiscredit(credits[0]!.id, { note: 'Day delivery changed', points: -5 });
        expect((await searchDiscredits(deductee.id, '"night shift complete"', 1, 'NEWEST')).discredits).toHaveLength(0);

        const disputes = await listDisputes(deductee.id, start, end, 1, 'OLDEST');
        expect(disputes.disputes[0]).toMatchObject({
            name: labels[0],
            doer_id: issuer.id,
            source: 'Checklists/Delegated',
        });
        expect(disputes.disputes).toHaveLength(Math.min(3, PAGINATION_MAX));
        if (PAGINATION_MAX === 2)
            expect((await listDisputes(deductee.id, start, end, 2, 'OLDEST')).disputes[0]?.name).toBe(labels[2]);
        expect(
            (
                await searchDisputes(deductee.id, start, end, '"john doe" March 2031 "night shift"', 1, 'NEWEST')
            ).disputes.map(({ name }) => name),
        ).toEqual([...labels].reverse().slice(0, PAGINATION_MAX));
        expect((await searchDisputes(deductee.id, start, end, '""', 1, 'OLDEST')).disputes).toEqual([]);
    } finally {
        await prisma.performanceDiscredit.deleteMany({ where: { deductee_id: deductee.id } });
        await prisma.checklistTask.deleteMany({ where: { assigner_id: deductee.id } });
        await invalidateDisputes(deductee.id);
        await scope.cleanup();
    }
});
