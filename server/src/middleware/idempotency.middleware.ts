import type { Request, Response, NextFunction } from 'express';
import { redis } from 'config/cache.config';
import { sendError } from 'util/response.util';

const KEY_PREFIX = 'v1:requests:idempotency:';
const TTL_SECONDS = 24 * 60 * 60;
const WAIT_MS = 15_000;
const POLL_MS = 250;
const KEY_PATTERN = /^[a-z0-9]{16,64}$/i;
const SAFE_METHODS = new Set(['GET', 'HEAD', 'OPTIONS']);

interface StoredResponse {
    fingerprint: string;
    status?: number;
    body?: unknown;
}

const isRetryable = (status: number): boolean =>
    status === 401 || status === 403 || status === 408 || status === 429 || status >= 500;

const sleep = (ms: number): Promise<void> => new Promise((resolve) => setTimeout(resolve, ms));

const readStored = async (key: string): Promise<StoredResponse | null> => {
    const raw = await redis.get(key);
    return raw ? (JSON.parse(raw) as StoredResponse) : null;
};

const waitForResponse = async (key: string): Promise<StoredResponse | null> => {
    for (let waited = 0; waited <= WAIT_MS; waited += POLL_MS) {
        const stored = await readStored(key);
        if (!stored || stored.status !== undefined) return stored;
        await sleep(POLL_MS);
    }
    return readStored(key);
};

const captureResponse = (res: Response, key: string, fingerprint: string): void => {
    let settled = false;
    const json = res.json.bind(res);
    res.json = (body?: unknown) => {
        settled = true;
        const status = res.statusCode;
        if (isRetryable(status)) void redis.del(key);
        else void redis.set(key, JSON.stringify({ fingerprint, status, body }), 'EX', TTL_SECONDS);
        return json(body);
    };
    res.on('close', () => {
        if (!settled) void redis.del(key);
    });
};

export const idempotent = async (req: Request, res: Response, next: NextFunction): Promise<unknown> => {
    if (SAFE_METHODS.has(req.method)) return next();
    const header = req.get('idempotency-key');
    if (!header) return next();
    if (!KEY_PATTERN.test(header)) return sendError(res).message('Invalid idempotency key.').code(422).send();

    const device = req.get('x-device-id') ?? '';
    const key = `${KEY_PREFIX}${device}:${header}`;
    const fingerprint = `${req.method} ${req.originalUrl}`;

    const claimed = await redis.set(key, JSON.stringify({ fingerprint }), 'EX', TTL_SECONDS, 'NX');
    if (claimed) {
        captureResponse(res, key, fingerprint);
        return next();
    }

    const stored = await waitForResponse(key);
    if (!stored) return idempotent(req, res, next);
    if (stored.fingerprint !== fingerprint)
        return sendError(res).message('Idempotency key already used.').code(422).send();
    if (stored.status === undefined) return sendError(res).message('Request is still processing.').code(425).send();
    res.setHeader('Idempotent-Replayed', 'true');
    return res.status(stored.status).json(stored.body);
};
