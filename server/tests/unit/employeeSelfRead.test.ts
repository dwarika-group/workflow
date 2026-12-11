import { once } from 'node:events';
import type { Server } from 'node:http';
import type { AddressInfo } from 'node:net';
import express from 'express';
import type { NextFunction, Request, Response } from 'express';
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';

const mocks = vi.hoisted(() => ({
    show: vi.fn((req: Request, res: Response) => res.json({ id: req.params.employee_id })),
    search: vi.fn((_req: Request, res: Response) => res.json({ employees: [] })),
    getAttachment: vi.fn((req: Request, res: Response) =>
        res.json({ id: req.params.employee_id, type: req.params.type }),
    ),
    getRecordFile: vi.fn((req: Request, res: Response) => res.json({ id: req.params.employee_id })),
    update: vi.fn((_req: Request, res: Response) => res.sendStatus(200)),
    updateNote: vi.fn((_req: Request, res: Response) => res.sendStatus(200)),
    permissionCheck: vi.fn(),
}));

vi.mock('modules/employees/employees.controller', () => ({
    list: (_req: Request, res: Response) => res.json({ employees: [] }),
    search: mocks.search,
    show: mocks.show,
    showSessionEmployee: (req: Request, res: Response) => res.json({ employee: { id: req.user?.id } }),
    create: mocks.update,
    update: mocks.update,
    deactivate: mocks.update,
    reactivate: mocks.update,
    updateNote: mocks.updateNote,
    uploadAttachment: mocks.update,
    removeAttachment: mocks.update,
    getAttachment: mocks.getAttachment,
    uploadRecordFile: mocks.update,
    removeRecordFile: mocks.update,
    getRecordFile: mocks.getRecordFile,
    check: mocks.update,
}));
vi.mock('middleware/token.middleware', () => ({
    access: (req: Request, res: Response, next: NextFunction) => {
        const id = req.get('X-Employee-Id');
        if (!id) return res.sendStatus(401);
        req.user = { id } as Request['user'];
        next();
    },
}));
vi.mock('middleware/permission.middleware', () => ({
    permit: (module: string, mode: string) => (req: Request, res: Response, next: NextFunction) => {
        mocks.permissionCheck(module, mode, req.user?.id);
        const permission = req.get('X-Employees-Permission');
        if (permission !== 'WRITE' && (mode !== 'READ' || permission !== 'READ')) return res.sendStatus(403);
        next();
    },
}));
vi.mock('util/logger.util', () => ({ default: { warn: vi.fn(), error: vi.fn() } }));

import employeesRoutes from 'modules/employees/employees.routes';

const selfId = 'cm00000000000000000000001';
const otherId = 'cm00000000000000000000002';
const fileName = '12345678901234567890123456';
let server: Server;
let origin: string;

beforeAll(async () => {
    const app = express();
    app.use(express.json());
    app.use((req, _res, next) => {
        req.cookies = { csrf: 'csrf-token' };
        next();
    });
    app.use('/api/v1/employees', employeesRoutes);
    server = app.listen(0, '127.0.0.1');
    await once(server, 'listening');
    origin = `http://127.0.0.1:${(server.address() as AddressInfo).port}/api/v1/employees`;
});

afterAll(async () => {
    server.closeAllConnections();
    await new Promise<void>((resolve, reject) => server.close((error) => (error ? reject(error) : resolve())));
});

beforeEach(() => vi.clearAllMocks());

describe('employee self read permissions', () => {
    it('routes the session profile to the signed-in employee without requiring module access', async () => {
        const response = await fetch(`${origin}/me/show`, { headers: { 'X-Employee-Id': selfId } });
        expect(response.status).toBe(200);
        await expect(response.json()).resolves.toEqual({ employee: { id: selfId } });
        expect(mocks.permissionCheck).not.toHaveBeenCalled();
    });

    it('reads the signed-in employee through the existing show API without employee module permission', async () => {
        const response = await fetch(`${origin}/${selfId}/show`, { headers: { 'X-Employee-Id': selfId } });
        expect(response.status).toBe(200);
        await expect(response.json()).resolves.toEqual({ id: selfId });
        expect(mocks.show).toHaveBeenCalledOnce();
        expect(mocks.permissionCheck).not.toHaveBeenCalled();
    });

    it('denies another employee without READ permission', async () => {
        const response = await fetch(`${origin}/${otherId}/show`, { headers: { 'X-Employee-Id': selfId } });
        expect(response.status).toBe(403);
        expect(mocks.show).not.toHaveBeenCalled();
        expect(mocks.permissionCheck).toHaveBeenCalledExactlyOnceWith('EMPLOYEES', 'READ', selfId);
    });

    it.each(['READ', 'WRITE'])('reads another employee with %s permission', async (permission) => {
        const response = await fetch(`${origin}/${otherId}/show`, {
            headers: { 'X-Employee-Id': selfId, 'X-Employees-Permission': permission },
        });
        expect(response.status).toBe(200);
        await expect(response.json()).resolves.toEqual({ id: otherId });
        expect(mocks.show).toHaveBeenCalledOnce();
        expect(mocks.permissionCheck).toHaveBeenCalledExactlyOnceWith('EMPLOYEES', 'READ', selfId);
    });

    it('still requires authentication for the show API', async () => {
        const response = await fetch(`${origin}/${selfId}/show`);
        expect(response.status).toBe(401);
        expect(mocks.show).not.toHaveBeenCalled();
        expect(mocks.permissionCheck).not.toHaveBeenCalled();
    });

    it('validates the employee ID before deciding whether it is a self read', async () => {
        const response = await fetch(`${origin}/invalid/show`, { headers: { 'X-Employee-Id': 'invalid' } });
        expect(response.status).toBe(422);
        expect(mocks.show).not.toHaveBeenCalled();
        expect(mocks.permissionCheck).not.toHaveBeenCalled();
    });

    it('keeps search protected without employee module permission', async () => {
        const response = await fetch(`${origin}/search?q=employee`, { headers: { 'X-Employee-Id': selfId } });
        expect(response.status).toBe(403);
        expect(mocks.search).not.toHaveBeenCalled();
        expect(mocks.permissionCheck).toHaveBeenCalledExactlyOnceWith('EMPLOYEES', 'READ', selfId);
    });

    it('saves the signed-in employee note without employee module permission', async () => {
        const response = await fetch(`${origin}/me/note/modify`, {
            method: 'PUT',
            headers: {
                'Content-Type': 'application/json',
                'X-CSRF-Token': 'csrf-token',
                'X-Employee-Id': selfId,
            },
            body: JSON.stringify({ content: 'Updated note' }),
        });
        expect(response.status).toBe(200);
        expect(mocks.updateNote).toHaveBeenCalledOnce();
        expect(mocks.updateNote.mock.calls[0]![0].user?.id).toBe(selfId);
        expect(mocks.permissionCheck).not.toHaveBeenCalled();
    });

    it('keeps the self update API protected by WRITE permission', async () => {
        const response = await fetch(`${origin}/${selfId}/modify`, {
            method: 'PATCH',
            headers: {
                'Content-Type': 'application/json',
                'X-CSRF-Token': 'csrf-token',
                'X-Employee-Id': selfId,
                'X-Employees-Permission': 'READ',
            },
            body: JSON.stringify({ name: 'Updated name' }),
        });
        expect(response.status).toBe(403);
        expect(mocks.update).not.toHaveBeenCalled();
        expect(mocks.permissionCheck).toHaveBeenLastCalledWith('EMPLOYEES', 'WRITE', selfId);
    });

    describe.each([
        ['photo', `upload/photo/${fileName}.webp/show`],
        ['record file', `records/${fileName}.pdf/show`],
    ])('%s read permissions', (_type, path) => {
        it('reads the signed-in employee file without employee module permission', async () => {
            const response = await fetch(`${origin}/${selfId}/${path}`, { headers: { 'X-Employee-Id': selfId } });
            expect(response.status).toBe(200);
            expect(mocks.permissionCheck).not.toHaveBeenCalled();
        });

        it('denies another employee file without READ permission', async () => {
            const response = await fetch(`${origin}/${otherId}/${path}`, { headers: { 'X-Employee-Id': selfId } });
            expect(response.status).toBe(403);
            expect(mocks.getAttachment).not.toHaveBeenCalled();
            expect(mocks.getRecordFile).not.toHaveBeenCalled();
            expect(mocks.permissionCheck).toHaveBeenCalledExactlyOnceWith('EMPLOYEES', 'READ', selfId);
        });

        it('reads another employee file with READ permission', async () => {
            const response = await fetch(`${origin}/${otherId}/${path}`, {
                headers: { 'X-Employee-Id': selfId, 'X-Employees-Permission': 'READ' },
            });
            expect(response.status).toBe(200);
            expect(mocks.permissionCheck).toHaveBeenCalledExactlyOnceWith('EMPLOYEES', 'READ', selfId);
        });

        it('still requires authentication', async () => {
            const response = await fetch(`${origin}/${selfId}/${path}`);
            expect(response.status).toBe(401);
            expect(mocks.getAttachment).not.toHaveBeenCalled();
            expect(mocks.getRecordFile).not.toHaveBeenCalled();
        });

        it('validates the filename before allowing a self read', async () => {
            const invalidPath = path.replace(fileName, 'invalid');
            const response = await fetch(`${origin}/${selfId}/${invalidPath}`, {
                headers: { 'X-Employee-Id': selfId },
            });
            expect(response.status).toBe(422);
            expect(mocks.getAttachment).not.toHaveBeenCalled();
            expect(mocks.getRecordFile).not.toHaveBeenCalled();
            expect(mocks.permissionCheck).not.toHaveBeenCalled();
        });
    });

    it('preserves authenticated access to another employee avatar without module permission', async () => {
        const response = await fetch(`${origin}/${otherId}/upload/avatar/${fileName}.webp/show`, {
            headers: { 'X-Employee-Id': selfId },
        });
        expect(response.status).toBe(200);
        await expect(response.json()).resolves.toEqual({ id: otherId, type: 'avatar' });
        expect(mocks.permissionCheck).not.toHaveBeenCalled();
    });
});
