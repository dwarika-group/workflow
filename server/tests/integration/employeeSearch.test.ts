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
    await dropByPattern('employees:search:*');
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
            'female ab+ masters',
            "18/07/1995 married baha'i indian",
            '9:30 am 8 hours 30 minutes',
            'has 1 permission pipelines',
            'permission count: 1',
        ]) {
            const { employees } = await searchEmployees(`directorysearch ${query}`);
            expect(employees.map(({ id }) => id)).toEqual([employee.id]);
            expect(employees[0]).not.toHaveProperty('birth_date');
            expect(employees[0]).not.toHaveProperty('religion');
        }
        for (const query of ['male', '9:30 pm', '2 permissions', 'broadcasts']) {
            const { employees } = await searchEmployees(`directorysearch ${query}`);
            expect(employees).toEqual([]);
        }
    });

    it('reevaluates presence when the same cached search is submitted later', async () => {
        const employee = await createEmployee(scope, 'directorypresence');
        const now = new Date();
        await cacheLatestActivity(employee.id, now);

        for (const [minutes, query] of [
            [0, 'online'],
            [8, 'idle'],
            [16, 'offline'],
        ] as const) {
            vi.setSystemTime(new Date(now.getTime() + minutes * 60_000));
            const { employees } = await searchEmployees(`directorypresence ${query}`);
            expect(employees.map(({ id }) => id)).toEqual([employee.id]);
        }

        const { employees } = await searchEmployees('directorypresence online');
        expect(employees).toEqual([]);
    });
});
