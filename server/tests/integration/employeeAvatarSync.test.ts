import { describe, it, expect, afterEach, vi } from 'vitest';
import fs from 'fs';
import path from 'path';
import sharp from 'sharp';
import { prisma } from 'config/database.config';
import { redis } from 'config/cache.config';
import { DELETION_JOBS, UPLOAD_HOLD_MS } from 'util/fileDeletionQueue.util';
import { queueAvatarDeletion, saveEmployeeRecordFile, uploadAvatar } from 'modules/employees/employees.storage';
import { iUpdate } from 'modules/employees/employees.validation';
import type { UpdateBody } from 'modules/employees/employees.types';
import {
    read,
    updateEmployee,
    uploadEmployeeRecordFile,
    removeEmployeeRecordFile,
} from 'modules/employees/employees.service';
import { drainFileDeletions } from '../drainFileDeletions';

const EMPLOYEES_DIR = path.join(__dirname, '../../uploads/employees');

let employeeId: string | null = null;
afterEach(async () => {
    if (employeeId) {
        fs.rmSync(path.join(EMPLOYEES_DIR, employeeId), { recursive: true, force: true });
        await prisma.employee.delete({ where: { id: employeeId } }).catch(() => {});
        employeeId = null;
    }
});

const createEmployee = async (avatarName: string | null = null) => {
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
            ...(avatarName
                ? {
                      records: {
                          create: [
                              { type: 'PHOTO', name: 'Avatar', data: avatarName },
                              { type: 'PHOTO', name: 'Photo', data: avatarName },
                          ],
                      },
                  }
                : {}),
        },
        select: { id: true },
    });
    employeeId = employee.id;
    return employee.id;
};

const readAvatarName = async (id: string) => {
    const rows = await prisma.employeeRecord.findMany({
        where: { employee_id: id, type: 'PHOTO' },
        select: { name: true, data: true },
        orderBy: { name: 'asc' },
    });
    if (rows.length === 0) return null;
    expect(rows.map((row) => row.name)).toEqual(['Avatar', 'Photo']);
    expect(rows[0]!.data).toBe(rows[1]!.data);
    return rows[0]!.data;
};

const pdfFile = () =>
    ({
        buffer: Buffer.from('%PDF-1.4\n%%EOF'),
        mimetype: 'application/pdf',
        originalname: 'record.pdf',
    }) as Express.Multer.File;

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
        const storedName = '00000000000000000000000001.webp';
        const id = await createEmployee(storedName);

        const body = iUpdate.schema.parse({ designation: 'Photo Sync Tester', avatar_url: 'blob:http://localhost/x' });
        expect(body).not.toHaveProperty('avatar_url');

        const { socketEmployee } = await updateEmployee(id, body as UpdateBody, true);
        expect(socketEmployee).toMatchObject({ id, designation: 'Photo Sync Tester' });
        expect(socketEmployee).not.toHaveProperty('avatar');
        expect(socketEmployee).not.toHaveProperty('photo');
        expect(await readAvatarName(id)).toBe(storedName);
    });

    it('sends the new photo name on upload and null on removal', async () => {
        const id = await createEmployee();

        const uploaded = await uploadEmployeeRecordFile(id, 'photo', await photoFile(), null);
        expect(uploaded.name).toMatch(/^\d{26}\.webp$/);
        expect(uploaded.socketEmployee).toMatchObject({ id, avatar: uploaded.name, photo: uploaded.name });
        expect(await readAvatarName(id)).toBe(uploaded.name);
        expect(fs.existsSync(path.join(EMPLOYEES_DIR, id, 'avatar', uploaded.name))).toBe(true);
        expect(fs.existsSync(path.join(EMPLOYEES_DIR, id, 'photo', uploaded.name))).toBe(true);

        const replaced = await uploadEmployeeRecordFile(id, 'photo', await photoFile(), uploaded.name);
        expect(await readAvatarName(id)).toBe(replaced.name);
        await drainFileDeletions();
        expect(fs.existsSync(path.join(EMPLOYEES_DIR, id, 'avatar', uploaded.name))).toBe(false);
        expect(fs.existsSync(path.join(EMPLOYEES_DIR, id, 'photo', uploaded.name))).toBe(false);

        const removed = await removeEmployeeRecordFile(id, 'photo', replaced.name);
        expect(removed?.socketEmployee).toMatchObject({ id, avatar: null, photo: null });
        expect(await readAvatarName(id)).toBeNull();
    });

    it('keeps a newer photo when a stale removal arrives', async () => {
        const id = await createEmployee('00000000000000000000000001.webp');
        const current = await uploadEmployeeRecordFile(
            id,
            'photo',
            await photoFile(),
            '00000000000000000000000001.webp',
        );

        expect(await removeEmployeeRecordFile(id, 'photo', '00000000000000000000000001.webp')).toBeNull();
        expect(await readAvatarName(id)).toBe(current.name);
    });

    it('keeps the photo record apart from the document records', async () => {
        const id = await createEmployee('00000000000000000000000001.webp');

        const { employee } = await updateEmployee(
            id,
            iUpdate.schema.parse({ records: [{ name: 'PAN Card', number: 'ABCDE1234F' }] }) as UpdateBody,
            true,
        );
        expect(employee.avatar).toBe('00000000000000000000000001.webp');
        expect(employee.photo).toBe('00000000000000000000000001.webp');
        expect(employee.records).toEqual([
            { id: expect.any(String), name: 'PAN Card', number: 'ABCDE1234F', url: null },
        ]);

        const recordId = employee.records[0]!.id;
        const document = await uploadEmployeeRecordFile(id, 'document', pdfFile(), null, recordId);
        expect(document.name).toMatch(/^\d{26}\.pdf$/);
        expect(
            (await prisma.employeeRecord.findUniqueOrThrow({ where: { id: recordId }, select: { data: true } })).data,
        ).toBe(document.name);
        expect((await read(id)).records).toEqual([
            { id: recordId, name: 'PAN Card', number: 'ABCDE1234F', url: document.name },
        ]);

        await updateEmployee(id, iUpdate.schema.parse({ records: [] }) as UpdateBody, true);
        expect(await readAvatarName(id)).toBe('00000000000000000000000001.webp');
        expect(await prisma.employeeRecord.count({ where: { employee_id: id, type: 'DOCUMENT' } })).toBe(0);
        expect(await prisma.employeeRecord.count({ where: { employee_id: id } })).toBe(2);
    });

    it('clears a document file by its name and ignores an unknown name', async () => {
        const id = await createEmployee();
        const { employee } = await updateEmployee(
            id,
            iUpdate.schema.parse({ records: [{ name: 'Aadhaar Card', number: '1234' }] }) as UpdateBody,
            true,
        );
        const recordId = employee.records[0]!.id;
        const { name } = await uploadEmployeeRecordFile(id, 'document', pdfFile(), null, recordId);

        await removeEmployeeRecordFile(id, 'document', '99999999999999999999999999.pdf');
        expect((await read(id)).records[0]?.url).toBe(name);

        await removeEmployeeRecordFile(id, 'document', name);
        expect((await read(id)).records[0]?.url).toBeNull();
        await drainFileDeletions();
        expect(fs.existsSync(path.join(EMPLOYEES_DIR, id, 'documents', name))).toBe(false);
    });

    it('refuses to replace a file that was already changed', async () => {
        const id = await createEmployee('00000000000000000000000001.webp');
        await expect(uploadEmployeeRecordFile(id, 'photo', await photoFile(), null)).rejects.toMatchObject({
            code: 409,
        });
        await expect(
            uploadEmployeeRecordFile(id, 'photo', await photoFile(), '00000000000000000000000002.webp'),
        ).rejects.toMatchObject({ code: 409 });
        expect(await readAvatarName(id)).toBe('00000000000000000000000001.webp');

        const { employee } = await updateEmployee(
            id,
            iUpdate.schema.parse({ records: [{ name: 'PAN Card', number: 'ABCDE1234F' }] }) as UpdateBody,
            true,
        );
        const recordId = employee.records[0]!.id;
        const { name } = await uploadEmployeeRecordFile(id, 'document', pdfFile(), null, recordId);
        await expect(uploadEmployeeRecordFile(id, 'document', pdfFile(), null, recordId)).rejects.toMatchObject({
            code: 409,
        });
        const next = await uploadEmployeeRecordFile(id, 'document', pdfFile(), name, recordId);
        expect((await read(id)).records[0]?.url).toBe(next.name);
        await drainFileDeletions();
        expect(fs.readdirSync(path.join(EMPLOYEES_DIR, id, 'documents'))).toEqual([next.name]);
    });

    it('refuses a document upload without a record', async () => {
        const id = await createEmployee();
        await expect(uploadEmployeeRecordFile(id, 'document', pdfFile(), null)).rejects.toMatchObject({ code: 404 });
    });

    const later = <T>(ms: number, run: () => Promise<T>): Promise<T> => {
        const clock = vi.spyOn(Date, 'now').mockReturnValue(Date.now() + ms);
        return run().finally(() => clock.mockRestore());
    };
    const stored = (id: string, folder: string, name: string) =>
        fs.existsSync(path.join(EMPLOYEES_DIR, id, folder, name));

    it('keeps saved uploads and deletes an upload whose save never finished after an hour', async () => {
        const id = await createEmployee();
        const photo = await uploadEmployeeRecordFile(id, 'photo', await photoFile(), null);
        const { employee } = await updateEmployee(
            id,
            iUpdate.schema.parse({ records: [{ name: 'PAN Card', number: 'ABCDE1234F' }] }) as UpdateBody,
            true,
        );
        const document = await uploadEmployeeRecordFile(id, 'document', pdfFile(), null, employee.records[0]!.id);
        expect(await redis.hget(DELETION_JOBS, `employees/${id}/avatar/${photo.name}`)).toBeNull();
        expect(await redis.hget(DELETION_JOBS, `employees/${id}/documents/${document.name}`)).toBeNull();

        const unsavedDocument = await saveEmployeeRecordFile(pdfFile(), id);
        const unsavedPhoto = await uploadAvatar(await photoFile(), id);
        await later(UPLOAD_HOLD_MS - 1_000, drainFileDeletions);
        expect(stored(id, 'documents', unsavedDocument)).toBe(true);
        expect(stored(id, 'avatar', unsavedPhoto)).toBe(true);

        await later(UPLOAD_HOLD_MS + 1_000, drainFileDeletions);
        expect(stored(id, 'documents', unsavedDocument)).toBe(false);
        expect(stored(id, 'avatar', unsavedPhoto)).toBe(false);
        expect(stored(id, 'photo', unsavedPhoto)).toBe(false);
        expect(stored(id, 'avatar', photo.name)).toBe(true);
        expect(stored(id, 'photo', photo.name)).toBe(true);
        expect(stored(id, 'documents', document.name)).toBe(true);
    });

    it('never deletes an employee file that is still in use', async () => {
        const id = await createEmployee();
        const { name } = await uploadEmployeeRecordFile(id, 'photo', await photoFile(), null);
        await queueAvatarDeletion(id, name);
        await drainFileDeletions();
        expect(stored(id, 'avatar', name)).toBe(true);
        expect(stored(id, 'photo', name)).toBe(true);
        expect(await readAvatarName(id)).toBe(name);
    });
});
