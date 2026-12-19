import { describe, it, expect, beforeEach, vi } from 'vitest';
import { EventEmitter } from 'node:events';
import type { Request, Response } from 'express';

const { store } = vi.hoisted(() => ({ store: new Map<string, string>() }));
vi.mock('config/cache.config', () => ({
    redis: {
        get: async (key: string) => store.get(key) ?? null,
        set: async (key: string, value: string, ...args: string[]) => {
            if (args.includes('NX') && store.has(key)) return null;
            store.set(key, value);
            return 'OK';
        },
        del: async (key: string) => (store.delete(key) ? 1 : 0),
    },
}));

const { idempotent } = await import('middleware/idempotency.middleware');

const KEY = 'cmw8ty3ql007avqijxrx4dwqy';

const request = (key?: string, url = '/api/v1/checklists/create', method = 'POST') =>
    ({
        method,
        originalUrl: url,
        get: (name: string) => (name.toLowerCase() === 'idempotency-key' ? key : undefined),
    }) as unknown as Request;

const response = () => {
    const emitter = new EventEmitter();
    const sent: { status?: number; body?: unknown; headers: Record<string, string> } = { headers: {} };
    const res = {
        statusCode: 200,
        status(code: number) {
            this.statusCode = code;
            sent.status = code;
            return this;
        },
        json(body: unknown) {
            sent.status = this.statusCode;
            sent.body = body;
            return this;
        },
        setHeader(name: string, value: string) {
            sent.headers[name] = value;
        },
        on: (event: string, listener: () => void) => emitter.on(event, listener),
    };
    return { res: res as unknown as Response, sent, close: () => emitter.emit('close') };
};

const flush = () => new Promise((resolve) => setTimeout(resolve, 0));

describe('idempotent writes', () => {
    beforeEach(() => store.clear());

    it('runs a write once and replays the stored answer for a repeated key', async () => {
        const handler = vi.fn((res: Response) => res.status(201).json({ success: true, data: { id: 't1' } }));

        const first = response();
        await idempotent(request(KEY), first.res, () => handler(first.res));
        await flush();

        const second = response();
        await idempotent(request(KEY), second.res, () => handler(second.res));

        expect(handler).toHaveBeenCalledTimes(1);
        expect(second.sent).toMatchObject({ status: 201, body: { success: true, data: { id: 't1' } } });
        expect(second.sent.headers['Idempotent-Replayed']).toBe('true');
    });

    it('lets a write run again after a retryable answer', async () => {
        const handler = vi.fn((res: Response) => res.status(503).json({ success: false }));
        const first = response();
        await idempotent(request(KEY), first.res, () => handler(first.res));
        await flush();
        const second = response();
        await idempotent(request(KEY), second.res, () => handler(second.res));
        expect(handler).toHaveBeenCalledTimes(2);
    });

    it('releases the key when the connection closes without an answer', async () => {
        const first = response();
        await idempotent(request(KEY), first.res, () => undefined);
        first.close();
        await flush();
        const handler = vi.fn();
        await idempotent(request(KEY), response().res, handler);
        expect(handler).toHaveBeenCalledTimes(1);
    });

    it('refuses a key reused for another request', async () => {
        const first = response();
        await idempotent(request(KEY), first.res, () => first.res.status(200).json({ success: true }));
        await flush();
        const second = response();
        const handler = vi.fn();
        await idempotent(request(KEY, '/api/v1/checklists/x/withdraw', 'DELETE'), second.res, handler);
        expect(handler).not.toHaveBeenCalled();
        expect(second.sent.status).toBe(422);
    });

    it('passes reads and writes without a key straight through', async () => {
        const handler = vi.fn();
        await idempotent(request(KEY, '/api/v1/checklists/list', 'GET'), response().res, handler);
        await idempotent(request(undefined), response().res, handler);
        expect(handler).toHaveBeenCalledTimes(2);
        expect(store.size).toBe(0);
    });

    it('rejects a malformed key', async () => {
        const { res, sent } = response();
        const handler = vi.fn();
        await idempotent(request('bad key!'), res, handler);
        expect(handler).not.toHaveBeenCalled();
        expect(sent.status).toBe(422);
    });
});
