import { once } from 'node:events';
import type { Server } from 'node:http';
import type { AddressInfo } from 'node:net';
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';
import app from 'core/app';
import { NOTE_FORMAT, NOTE_MAX_LENGTH } from 'util/noteFormat';

vi.mock('core/routes', async () => {
    const { default: express } = await import('express');
    const { iNote } = await import('modules/employees/employees.validation');
    const { validate } = await import('middleware/validation.middleware');
    const router = express.Router();
    router.put('/employees/me/note/modify', validate(iNote), (req, res) => {
        res.json({ length: req.body.content.length });
    });
    router.put('/other', (_req, res) => {
        res.sendStatus(204);
    });
    return { default: router };
});

vi.mock('middleware/certify.middleware', () => ({
    certify: (_req: unknown, _res: unknown, next: () => void) => next(),
}));
vi.mock('middleware/limited.middleware', () => ({
    limited: (_req: unknown, _res: unknown, next: () => void) => next(),
}));
vi.mock('middleware/activity.middleware', () => ({
    trackActivity: (_req: unknown, _res: unknown, next: () => void) => next(),
}));

let server: Server;
let origin: string;

beforeAll(async () => {
    server = app.listen(0, '127.0.0.1');
    await once(server, 'listening');
    origin = `http://127.0.0.1:${(server.address() as AddressInfo).port}/api/v1`;
});

afterAll(async () => {
    server.closeAllConnections();
    await new Promise<void>((resolve, reject) => server.close((error) => (error ? reject(error) : resolve())));
});

const send = (body: string, path = '/employees/me/note/modify') =>
    fetch(origin + path, { method: 'PUT', headers: { 'content-type': 'application/json' }, body });

const noteOfLength = (length: number, character: string) => {
    const note = (text: string) =>
        JSON.stringify({
            format: NOTE_FORMAT,
            version: 1,
            alignment: 'left',
            content: { type: 'doc', content: [{ type: 'paragraph', content: [{ type: 'text', text }] }] },
        });
    return note(character.repeat(length - note('').length));
};

describe('note request limits', () => {
    it('accepts the full note limit even when JSON escapes each character', async () => {
        const body = JSON.stringify({ content: noteOfLength(NOTE_MAX_LENGTH, ' ') }).replaceAll(' ', '\\u0020');
        const response = await send(body);
        expect(response.status).toBe(200);
        expect(await response.json()).toEqual({ length: NOTE_MAX_LENGTH });
    });

    it('rejects notes above the character limit after parsing', async () => {
        const response = await send(JSON.stringify({ content: noteOfLength(NOTE_MAX_LENGTH + 1, '界') }));
        expect(response.status).toBe(422);
        expect(await response.json()).toMatchObject({ message: 'Content is too long.' });
    });

    it('rejects content that is not a note', async () => {
        const response = await send(JSON.stringify({ content: 'plain text' }));
        expect(response.status).toBe(422);
        expect(await response.json()).toMatchObject({ message: 'Content is invalid.' });
    });

    it('keeps the default JSON size limit for other routes', async () => {
        const response = await send(JSON.stringify({ content: '界'.repeat(NOTE_MAX_LENGTH) }), '/other');
        expect(response.status).toBe(413);
        await response.json();
    });
});
