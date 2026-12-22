import { afterEach, expect, it } from 'vitest';
import { prisma } from 'config/database.config';
import { fetchUnplanned, searchUnplanned } from 'modules/checklists/unplanned/unplanned.service';
import { fetchDelegated, searchDelegated } from 'modules/checklists/delegated/delegated.service';
import {
    fetchRepeating,
    searchRepeating,
    endRepeating,
    updateRepeatingRemarks,
} from 'modules/checklists/repeating/repeating.service';
import { createEmployee, createScope } from '../fixtures';
import { PAGINATION_MAX } from 'config/env.config';

const scope = createScope();
const day = new Date('2099-11-18T00:00:00.000Z');

afterEach(async () => {
    const ids = [...scope.employeeIds];
    await prisma.checklistTask.deleteMany({ where: { doer_id: { in: ids } } });
    await prisma.checklistTaskRepeating.deleteMany({ where: { doer_id: { in: ids } } });
    await scope.cleanup();
    scope.employeeIds.length = 0;
});

it('matches quoted phrases, either unquoted word, people and dates in the three Checklist searches', async () => {
    const assigner = await createEmployee(scope, 'John Doe');
    const doer = await createEmployee(scope, 'Site teammate');
    await prisma.employee.update({ where: { id: doer.id }, data: { designation: 'Night technician' } });
    const rule = await prisma.checklistTaskRepeating.create({
        data: { doer_id: assigner.id, name: 'night shift patrol', starts_at: day, frequency: 'DAILY' },
    });
    const delegated = await prisma.checklistTask.create({
        data: {
            assigner_id: assigner.id,
            doer_id: doer.id,
            planned_at: day,
            name: 'night shift 100% audit',
            priority: 'HIGH',
        },
    });
    const other = await prisma.checklistTask.create({
        data: { assigner_id: assigner.id, doer_id: doer.id, planned_at: day, name: 'night gate shift audit' },
    });
    const occurrence = await prisma.checklistTask.create({
        data: {
            assigner_id: assigner.id,
            doer_id: assigner.id,
            planned_at: day,
            name: rule.name,
            repeating_id: rule.id,
        },
    });
    const ids = (result: { tasks: { id: string }[] }) => result.tasks.map(({ id }) => id);

    expect(ids(await searchDelegated(assigner.id, '"night shift" technician november 18 2099'))).toEqual(
        expect.arrayContaining([delegated.id, other.id]),
    );
    expect(ids(await searchDelegated(assigner.id, 'night shift'))).toEqual(
        expect.arrayContaining([delegated.id, other.id]),
    );
    expect(ids(await searchDelegated(assigner.id, '"night shift"'))).toEqual([delegated.id]);
    expect(ids(await searchDelegated(assigner.id, '"night shift'))).toEqual([delegated.id]);
    expect(ids(await searchDelegated(assigner.id, '100% ""'))).toEqual([delegated.id]);
    expect(ids(await searchDelegated(assigner.id, '100_', 1, 'NEWEST', delegated.id))).toEqual([]);
    expect(ids(await searchUnplanned(doer.id, '"john doe" "night shift"'))).toEqual(
        expect.arrayContaining([delegated.id, other.id]),
    );
    expect(ids(await searchRepeating(assigner.id, '"john doe" wednesday 2099'))).toEqual([occurrence.id]);
    expect((await searchUnplanned(doer.id, '100%')).tasks[0]).toMatchObject({ assigner_id: assigner.id });
    expect((await searchUnplanned(doer.id, '100%')).tasks[0]).not.toHaveProperty('assigner');

    expect(ids(await searchDelegated(assigner.id, '"high priority"'))).toEqual([delegated.id]);
    expect(ids(await searchRepeating(assigner.id, 'daily november 11'))).toEqual([occurrence.id]);
    expect(ids(await searchRepeating(assigner.id, '"check the gate"'))).toEqual([]);
    await updateRepeatingRemarks(rule.id, assigner.id, 'Check the gate');
    expect(ids(await searchRepeating(assigner.id, '"check the gate" daily'))).toEqual([occurrence.id]);
    await updateRepeatingRemarks(rule.id, assigner.id, 'Gate checked');
    expect(ids(await searchRepeating(assigner.id, '"check the gate"'))).toEqual([]);
    expect(ids(await searchRepeating(assigner.id, '"check the gate" daily'))).toEqual([occurrence.id]);

    await expect(endRepeating(occurrence.id, assigner.id)).resolves.toBeNull();
    await expect(endRepeating(rule.id, doer.id)).rejects.toMatchObject({ code: 403 });
    await expect(endRepeating(rule.id, assigner.id)).resolves.toMatchObject({ repeating_id: rule.id });
    expect(await prisma.checklistTaskRepeating.findUnique({ where: { id: rule.id } })).toBeNull();
});

it('paginates list and search for every tab using the configured page size and order', async () => {
    const assigner = await createEmployee(scope, 'Pagination assigner');
    const doer = await createEmployee(scope, 'Pagination doer');
    const rule = await prisma.checklistTaskRepeating.create({
        data: { doer_id: assigner.id, name: 'pagination checks', starts_at: day, frequency: 'DAILY' },
    });
    const dates = Array.from({ length: PAGINATION_MAX + 1 }, (_, index) => {
        const date = new Date(day);
        date.setUTCDate(date.getUTCDate() + index);
        return date;
    });
    const name = 'Pagination test entry';
    await prisma.checklistTask.createMany({
        data: dates.flatMap((planned_at) => [
            { name, assigner_id: assigner.id, doer_id: assigner.id, planned_at },
            { name, assigner_id: assigner.id, doer_id: assigner.id, planned_at, repeating_id: rule.id },
            { name, assigner_id: assigner.id, doer_id: doer.id, planned_at },
        ]),
    });

    for (const queryPage of [
        (page: number) => fetchUnplanned(assigner.id, page, 'NEWEST'),
        (page: number) => fetchRepeating(assigner.id, page, 'NEWEST'),
        (page: number) => fetchDelegated(assigner.id, page, 'NEWEST'),
        (page: number) => searchUnplanned(assigner.id, name, page, 'NEWEST'),
        (page: number) => searchRepeating(assigner.id, name, page, 'NEWEST'),
        (page: number) => searchDelegated(assigner.id, name, page, 'NEWEST'),
    ]) {
        const first = await queryPage(1);
        expect(first.tasks).toHaveLength(PAGINATION_MAX);
        expect(new Date(first.tasks[0]!.planned_at).toISOString()).toBe(dates[PAGINATION_MAX]!.toISOString());
        expect(first.pagination).toEqual({ current_page: 1, total_pages: 2, has_next: true });
        const next = await queryPage(2);
        expect(next.tasks).toHaveLength(1);
        expect(new Date(next.tasks[0]!.planned_at).toISOString()).toBe(dates[0]!.toISOString());
        expect(next.pagination).toEqual({ current_page: 2, total_pages: 2, has_next: false });
    }
});
