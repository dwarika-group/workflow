import { afterEach, describe, expect, it, vi } from 'vitest';
import { prisma } from 'config/database.config';
import { dropByPattern } from 'config/cache.config';
import { cacheLatestActivity } from 'modules/attendance/activity/activity.cache';
import { searchEmployees } from 'modules/employees/employees.service';
import { createEmployee, createScope } from '../fixtures';

let scope = createScope();

afterEach(async () => {
    vi.useRealTimers();
    await prisma.employeePermission.deleteMany({ where: { employee_id: { in: scope.employeeIds } } });
    await dropByPattern('v1:employees:search:*');
    await scope.cleanup();
    scope = createScope();
});

describe('employee search', () => {
    it('matches General details and enabled permissions without returning private fields', async () => {
        const employee = await createEmployee(scope, 'directorysearch');
        await prisma.employee.update({
            where: { id: employee.id },
            data: {
                gender: 'FEMALE',
                blood_group: 'AB_POS',
                qualification: 'MASTERS',
                birth_date: new Date('1995-07-18'),
                marital_status: 'MARRIED',
                religion: 'BAHAI',
                nationality: 'INDIAN',
                start_time: '09:30',
                working_hours: 8,
                break_duration: 30,
                permissions: { create: { name: 'PIPELINES', status: 'READ' } },
            },
        });

        for (const query of [
            'female',
            'ab+',
            'masters',
            '18/07/1995',
            "baha'i",
            '"9:30 am"',
            '"8 hours"',
            '"30 minutes"',
            'pipelines',
            '"permission count: 1"',
        ]) {
            const { employees } = await searchEmployees(query);
            const match = employees.find(({ id }) => id === employee.id);
            expect(match).toBeDefined();
            expect(match).not.toHaveProperty('birth_date');
            expect(match).not.toHaveProperty('religion');
        }
        for (const query of ['male', '"9:30 pm"', '"2 permissions"', 'broadcasts']) {
            const { employees } = await searchEmployees(query);
            expect(employees.map(({ id }) => id)).not.toContain(employee.id);
        }
    });

    it('reevaluates presence when the same cached search is submitted later', async () => {
        const employee = await createEmployee(scope, 'directorypresence');
        const teammate = await createEmployee(scope, 'team presence');
        const now = new Date();
        await cacheLatestActivity(employee.id, now);
        await cacheLatestActivity(teammate.id, new Date(now.getTime() - 8 * 60_000));

        const query = 'online idle';
        const ids = async (q: string) => (await searchEmployees(q)).employees.map(({ id }) => id);
        expect(await ids(query)).toEqual(expect.arrayContaining([employee.id, teammate.id]));
        expect(await ids('"online idle"')).not.toContain(employee.id);

        vi.setSystemTime(new Date(now.getTime() + 8 * 60_000));
        expect(await ids(query)).toContain(employee.id);
        expect(await ids(query)).not.toContain(teammate.id);
        expect(await ids('online "team presence"')).toContain(teammate.id);

        vi.setSystemTime(new Date(now.getTime() + 16 * 60_000));
        expect(await ids(query)).not.toContain(employee.id);
        expect(await ids('offline')).toContain(employee.id);
    });
});
