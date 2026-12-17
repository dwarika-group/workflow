import { describe, it, expect, afterEach, vi } from 'vitest';
import { prisma } from 'config/database.config';

const { emitToUsers } = vi.hoisted(() => ({ emitToUsers: vi.fn() }));
vi.mock('core/emitter', () => ({ emitToUsers, emitToAll: vi.fn(), emitToUser: vi.fn() }));

import { emitEmployeeRecords } from 'modules/employees/employees.socket';
import { updateEmployee } from 'modules/employees/employees.service';
import { iUpdate } from 'modules/employees/employees.validation';
import type { UpdateBody } from 'modules/employees/employees.types';

const created: string[] = [];
afterEach(async () => {
    emitToUsers.mockClear();
    await prisma.employeePermission.deleteMany({ where: { employee_id: { in: created } } });
    await prisma.employee.deleteMany({ where: { id: { in: created } } });
    created.length = 0;
});

const makeEmployee = async (permission?: 'READ' | 'WRITE', deleted = false) => {
    const rnd = `${Date.now().toString(36)}${created.length}`;
    const employee = await prisma.employee.create({
        data: {
            name: `Test Records Socket ${rnd}`,
            phone_code: '+1',
            phone: rnd,
            designation: 'Tester',
            email: `test-records-${rnd}@example.com`,
            start_time: '09:00',
            working_hours: 8,
            break_duration: 30,
            gender: 'OTHER',
            qualification: 'BACHELORS',
            department: 'Engineering',
            blood_group: 'A_POS',
            ...(deleted ? { deleted_at: new Date() } : {}),
            ...(permission ? { permissions: { create: [{ name: 'EMPLOYEES', status: permission }] } } : {}),
        },
        select: { id: true },
    });
    created.push(employee.id);
    return employee.id;
};

const lastAudience = () => emitToUsers.mock.calls.at(-1)![0] as string[];

describe('employees:records:modify', () => {
    it('reaches the employee and every reader or writer, but not others', async () => {
        const self = await makeEmployee();
        const reader = await makeEmployee('READ');
        const writer = await makeEmployee('WRITE');
        const outsider = await makeEmployee();
        const removed = await makeEmployee('WRITE', true);

        await emitEmployeeRecords(self, []);

        expect(emitToUsers).toHaveBeenCalledOnce();
        const [, event, payload] = emitToUsers.mock.calls[0]!;
        expect(event).toBe('employees:records:modify');
        expect(payload).toEqual({ employee_id: self, records: [] });
        const audience = lastAudience();
        expect(audience).toEqual(expect.arrayContaining([self, reader, writer]));
        expect(audience).not.toContain(outsider);
        expect(audience).not.toContain(removed);
    });

    it('sends nothing when records did not change', async () => {
        const self = await makeEmployee();
        await emitEmployeeRecords(self, null);
        expect(emitToUsers).not.toHaveBeenCalled();
    });

    it('carries the saved documents after an update', async () => {
        const self = await makeEmployee();
        const body = iUpdate.schema.parse({ records: [{ name: 'PAN Card', number: 'ABCDE1234F' }] }) as UpdateBody;
        const { records } = await updateEmployee(self, body, true);
        expect(records).toEqual([expect.objectContaining({ name: 'PAN Card', number: 'ABCDE1234F', url: null })]);

        const untouched = await updateEmployee(self, iUpdate.schema.parse({ name: 'Renamed' }) as UpdateBody, true);
        expect(untouched.records).toBeNull();
    });
});
