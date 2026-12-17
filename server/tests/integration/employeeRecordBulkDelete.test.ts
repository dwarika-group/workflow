import { drainFileDeletions } from '../drainFileDeletions';
import { describe, it, expect, afterEach } from 'vitest';
import fs from 'fs';
import path from 'path';
import { prisma } from 'config/database.config';
import { updateEmployee } from 'modules/employees/employees.service';

const EMPLOYEES_DIR = path.join(__dirname, '../../uploads/employees');

let employeeId: string | null = null;
const createdFiles: string[] = [];
afterEach(async () => {
    for (const file of createdFiles.splice(0)) fs.rmSync(file, { force: true });
    if (employeeId) {
        await prisma.employee.delete({ where: { id: employeeId } }).catch(() => {});
        employeeId = null;
    }
});

describe("updating an employee's record list", () => {
    it('deletes the file of a record removed via the bulk records write', async () => {
        const rnd = Date.now().toString(36);
        const employee = await prisma.employee.create({
            data: {
                name: `Test Record Bulk Delete ${rnd}`,
                phone_code: '+1',
                phone: rnd,
                designation: 'Tester',
                email: `test-${rnd}@example.com`,
                start_time: '09:00',
                working_hours: 8,
                break_duration: 30,
                gender: 'OTHER',
                qualification: 'BACHELORS',
                department: 'Engineering',
                blood_group: 'A_POS',
            },
            select: { id: true },
        });
        employeeId = employee.id;

        const kept = await prisma.employeeRecord.create({
            data: { employee_id: employee.id, name: 'Kept Record', number: '1', type: 'DOCUMENT' },
            select: { id: true, name: true, number: true },
        });

        const filename = `${Date.now().toString().padStart(26, '0')}.pdf`;
        const dir = path.join(EMPLOYEES_DIR, employee.id, 'documents');
        fs.mkdirSync(dir, { recursive: true });
        const filePath = path.join(dir, filename);
        createdFiles.push(filePath);
        fs.writeFileSync(filePath, 'fake pdf data');

        const removed = await prisma.employeeRecord.create({
            data: {
                employee_id: employee.id,
                name: 'Removed Record',
                number: '2',
                type: 'DOCUMENT',
                data: filename,
            },
            select: { id: true },
        });

        await updateEmployee(
            employee.id,
            { records: [{ id: kept.id, name: kept.name, number: kept.number }] } as never,
            true,
        );

        expect(fs.existsSync(filePath)).toBe(true);
        await drainFileDeletions();
        expect(fs.existsSync(filePath)).toBe(false);
        const removedRow = await prisma.employeeRecord.findUnique({ where: { id: removed.id } });
        expect(removedRow).toBeNull();
        const keptRow = await prisma.employeeRecord.findUnique({ where: { id: kept.id } });
        expect(keptRow).not.toBeNull();
    });
});
