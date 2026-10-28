import { describe, it, expect, afterEach } from 'vitest';
import fs from 'fs';
import path from 'path';
import sharp from 'sharp';
import { prisma } from 'config/database.config';
import { iUpdate } from 'modules/employees/employees.validation';
import type { UpdateBody } from 'modules/employees/employees.types';
import {
    updateEmployee,
    uploadEmployeeAttachment,
    removeEmployeeAttachment,
} from 'modules/employees/employees.service';

const EMPLOYEES_DIR = path.join(__dirname, '../../uploads/employees');

let employeeId: string | null = null;
afterEach(async () => {
    if (employeeId) {
        fs.rmSync(path.join(EMPLOYEES_DIR, employeeId), { recursive: true, force: true });
        await prisma.employee.delete({ where: { id: employeeId } }).catch(() => {});
        employeeId = null;
    }
});

const createEmployee = async (avatarUrl: string | null = null) => {
    const rnd = Date.now().toString(36);
    const employee = await prisma.employee.create({
        data: {
            name: `Test Avatar Sync ${rnd}`,
            phone_code: '+1',
            phone: rnd,
            designation: 'Tester',
            email: `test-avatar-${rnd}@example.com`,
            start_time: '09:00',
            working_hours: 8,
            break_duration: 30,
            gender: 'OTHER',
            qualification: 'BACHELORS',
            department: 'Engineering',
            blood_group: 'A_POS',
            avatar_url: avatarUrl,
        },
        select: { id: true },
    });
    employeeId = employee.id;
    return employee.id;
};

const readAvatarUrl = async (id: string) =>
    (await prisma.employee.findUniqueOrThrow({ where: { id }, select: { avatar_url: true } })).avatar_url;

const photoFile = async () =>
    ({
        buffer: await sharp({ create: { width: 64, height: 64, channels: 3, background: '#1E88E5' } })
            .png()
            .toBuffer(),
        mimetype: 'image/png',
        originalname: 'photo.png',
    }) as Express.Multer.File;

describe('employee photo sync', () => {
    it('keeps the stored photo when an update sends a photo address', async () => {
        const storedUrl = '/api/v1/employees/kept/upload/avatar/00000000000000000000000001.webp/show';
        const id = await createEmployee(storedUrl);

        const body = iUpdate.schema.parse({ designation: 'Photo Sync Tester', avatar_url: 'blob:http://localhost/x' });
        expect(body).not.toHaveProperty('avatar_url');

        const { socketEmployee } = await updateEmployee(id, body as UpdateBody, true);
        expect(socketEmployee).toMatchObject({ id, designation: 'Photo Sync Tester' });
        expect(socketEmployee).not.toHaveProperty('avatar_url');
        expect(await readAvatarUrl(id)).toBe(storedUrl);
    });

    it('sends the new photo address on upload and an empty one on removal', async () => {
        const id = await createEmployee();

        const uploaded = await uploadEmployeeAttachment(id, await photoFile(), 'avatar');
        expect(uploaded.socketEmployee).toMatchObject({ id, avatar_url: uploaded.url });
        expect(await readAvatarUrl(id)).toBe(uploaded.url);

        const removed = await removeEmployeeAttachment(id, 'avatar');
        expect(removed.socketEmployee).toMatchObject({ id, avatar_url: null });
        expect(await readAvatarUrl(id)).toBeNull();
    });
});
