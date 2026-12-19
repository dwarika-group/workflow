import { describe, it, expect, vi } from 'vitest';
import { z } from 'zod';
import type { Request, Response } from 'express';
import { errorHandler } from 'middleware/error.middleware';
import { validate } from 'middleware/validation.middleware';
import { err } from 'util/errors.util';

const fakeResponse = () => {
    const reply: { status?: number; body?: Record<string, unknown> } = {};
    const res = {
        status(code: number) {
            reply.status = code;
            return res;
        },
        json(body: Record<string, unknown>) {
            reply.body = body;
            return res;
        },
    };
    return { res: res as unknown as Response, reply };
};

const request = (body: unknown = {}) => ({ method: 'PUT', originalUrl: '/test', body }) as unknown as Request;

const handle = (error: unknown) => {
    const { res, reply } = fakeResponse();
    errorHandler(error as never, request(), res, vi.fn());
    return reply;
};

describe('error replies', () => {
    it('keeps a deliberate message and its status', () => {
        expect(handle(err('Holiday could not be found.', 404))).toEqual({
            status: 404,
            body: { success: false, message: 'Holiday could not be found.' },
        });
    });

    it('replaces an unexpected error with a short reason', () => {
        expect(handle(new TypeError("Cannot read properties of undefined (reading 'id')"))).toEqual({
            status: 500,
            body: { success: false, message: 'Unexpected server error.' },
        });
    });

    it('gives known database failures a short reason', () => {
        const missing = Object.assign(new Error('An operation failed because a required record was not found.'), {
            code: 'P2025',
        });
        const duplicate = Object.assign(new Error('Unique constraint failed on the fields: (`phone`)'), {
            code: 'P2002',
        });

        expect(handle(missing)).toMatchObject({ status: 404, body: { message: 'Record no longer exists.' } });
        expect(handle(duplicate)).toMatchObject({ status: 409, body: { message: 'Record already exists.' } });
        expect(handle(Object.assign(new Error('Foreign key constraint violated'), { code: 'P2003' }))).toMatchObject({
            status: 409,
            body: { message: 'Linked record no longer exists.' },
        });
    });

    it('sends the current record with an already-done conflict', () => {
        const done = Object.assign(new Error('Task is already completed.'), { code: 409, data: { id: 't1' } });
        expect(handle(done)).toMatchObject({
            status: 409,
            body: { success: false, message: 'Task is already completed.', data: { id: 't1' } },
        });
    });

    it('answers a broken request body with 400', () => {
        const broken = Object.assign(new SyntaxError('Unexpected token } in JSON at position 10'), {
            status: 400,
            type: 'entity.parse.failed',
        });

        expect(handle(broken)).toMatchObject({ status: 400, body: { message: 'Request body is invalid.' } });
    });
});

describe('validation replies', () => {
    const schema = z.object({
        phone_code: z.string(),
        note: z.string().min(1).max(10),
        doer_ids: z.array(z.string()).max(1),
        start_time: z.string().regex(/^\d{2}:\d{2}$/),
        planned_at: z.coerce.date().min(new Date('2026-01-01T00:00:00.000Z')),
        password: z.string().regex(/^\S+$/, 'Password has invalid characters.'),
    });
    const valid = {
        phone_code: '+91',
        note: 'ok',
        doer_ids: ['a'],
        start_time: '09:00',
        planned_at: '2026-06-01',
        password: 'x',
    };

    const messageFor = (body: unknown) => {
        const { res, reply } = fakeResponse();
        const next = vi.fn();
        validate({ schema, type: 'body' })(request(body), res, next);
        expect(next).not.toHaveBeenCalled();
        expect(reply.status).toBe(422);
        return reply.body?.message;
    };

    it('names the field in a short sentence', () => {
        expect(messageFor({ ...valid, phone_code: undefined })).toBe('Phone code is required.');
        expect(messageFor({ ...valid, note: '' })).toBe('Note is required.');
        expect(messageFor({ ...valid, note: 'x'.repeat(11) })).toBe('Note is too long.');
        expect(messageFor({ ...valid, doer_ids: ['a', 'b'] })).toBe('Too many doers.');
        expect(messageFor({ ...valid, start_time: '9am' })).toBe('Start time is invalid.');
        expect(messageFor({ ...valid, planned_at: '2025-01-01' })).toBe('Planned date is too early.');
    });

    it('keeps a custom message as written', () => {
        expect(messageFor({ ...valid, password: 'two words' })).toBe('Password has invalid characters.');
    });
});
