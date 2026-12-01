import express from 'express';
import type { Request, Response } from 'express';
import { once } from 'node:events';
import type { Server } from 'node:http';
import type { AddressInfo } from 'node:net';
import jwt from 'jsonwebtoken';
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';

interface TestEmployee {
    id: string;
    phone: string;
    phone_code: string;
    email: string;
    deleted_at: Date | null;
    pin_hash: string | null;
    locked_at: Date | null;
}

const fake = vi.hoisted(() => ({
    employee: null as TestEmployee | null,
    values: new Map<string, string>(),
    deadlines: new Map<string, number>(),
    notifications: [] as { text: string; phone: string; email: string; subject: string }[],
    deletedKeys: [] as string[],
    writes: vi.fn(),
    emitToUser: vi.fn(),
    emitToAll: vi.fn(),
}));

vi.mock('config/database.config', () => ({
    prisma: {
        employee: {
            findUnique: async ({ where }: { where: { id: string } }) =>
                fake.employee?.id === where.id
                    ? {
                          ...fake.employee,
                          name: 'Employee',
                          designation: 'Tester',
                          avatar_url: null,
                          settings: [],
                          note: null,
                      }
                    : null,
            findMany: async () => (fake.employee ? [{ id: fake.employee.id, activities: [] }] : []),
            updateMany: async ({
                where,
                data,
            }: {
                where: { id: string; pin_hash: string | null; locked_at: Date | null };
                data: { pin_hash: string | null; locked_at: Date };
            }) => {
                const previous = fake.employee;
                if (
                    !previous ||
                    previous.deleted_at ||
                    previous.id !== where.id ||
                    previous.pin_hash !== where.pin_hash ||
                    previous.locked_at?.getTime() !== where.locked_at?.getTime()
                )
                    return { count: 0 };
                fake.employee = { ...previous, ...data };
                fake.writes(data);
                return { count: 1 };
            },
        },
    },
}));

vi.mock('config/cache.config', () => {
    const get = (key: string) => {
        if ((fake.deadlines.get(key) ?? Infinity) <= Date.now()) {
            fake.values.delete(key);
            fake.deadlines.delete(key);
        }
        return fake.values.get(key) ?? null;
    };
    const del = async (...keys: string[]) => {
        for (const key of keys) {
            fake.deletedKeys.push(key);
            fake.values.delete(key);
            fake.deadlines.delete(key);
        }
        return keys.length;
    };
    return {
        redis: {
            get: async (key: string) => get(key),
            mget: async (...keys: string[]) => keys.map(get),
            getdel: async (key: string) => {
                const value = get(key);
                await del(key);
                return value;
            },
            set: async (key: string, value: string, ...args: (string | number)[]) => {
                if (args.includes('NX') && get(key) !== null) return null;
                fake.values.set(key, value);
                if (args[0] === 'EX') fake.deadlines.set(key, Date.now() + Number(args[1]) * 1000);
                return 'OK';
            },
            del,
            incr: async (key: string) => {
                const value = Number(get(key) ?? '0') + 1;
                fake.values.set(key, String(value));
                return value;
            },
            expire: async (key: string, seconds: number) => {
                fake.deadlines.set(key, Date.now() + seconds * 1000);
                return 1;
            },
            eval: async (script: string, keys: number, key: string, ...args: (string | number)[]) => {
                if (keys === 6) {
                    const [version, attempts, block, budget, recent, ...values] = args.map(String);
                    const deadline = get(block!);
                    if (deadline) return [0, Number(deadline)];
                    if (script.includes('SISMEMBER')) {
                        const [window, max, candidate, metadata] = values;
                        const deadline = Date.now() + Number(window) * 1000;
                        const count = Number(get(budget!) ?? 0);
                        if (count && (fake.deadlines.get(budget!) ?? Infinity) > deadline)
                            fake.deadlines.set(budget!, deadline);
                        if (count >= Number(max)) return [1, Math.floor(fake.deadlines.get(budget!)! / 1000)];
                        fake.values.set(budget!, String(count + 1));
                        if (!count) fake.deadlines.set(budget!, deadline);
                        const issued = JSON.parse(get(recent!) ?? '[]') as string[];
                        let next = Number(candidate);
                        let code = String(next).padStart(4, '0');
                        while (issued.includes(code) || get(key) === code) {
                            next = (next + 1) % 10_000;
                            code = String(next).padStart(4, '0');
                        }
                        fake.values.set(key, code);
                        fake.values.set(version!, metadata!);
                        fake.values.set(recent!, JSON.stringify([...issued, code]));
                        for (const entry of [key, version!, recent!]) fake.deadlines.set(entry, deadline);
                        return [2, code];
                    }
                    const [input, now, ttl, max] = values;
                    const code = get(key);
                    if (code === null) return [1];
                    if (input === code) {
                        const metadata = get(version!) ?? 'null';
                        await del(key, version!, attempts!);
                        return [3, metadata];
                    }
                    const count = Number(get(attempts!) ?? 0) + 1;
                    fake.values.set(attempts!, String(count));
                    if (count < Number(max)) return [2];
                    const releaseAt = Number(now) + Number(ttl);
                    fake.values.set(block!, String(releaseAt));
                    fake.deadlines.set(block!, releaseAt * 1000);
                    await del(key, version!, attempts!);
                    return [0, releaseAt];
                }
                const seconds = Number(args[0]);
                const count = Number(get(key) ?? '0') + 1;
                fake.values.set(key, String(count));
                if (count === 1) fake.deadlines.set(key, Date.now() + seconds * 1000);
                return [count, Math.ceil((fake.deadlines.get(key)! - Date.now()) / 1000)];
            },
        },
        singleFlight: (_key: string, perform: () => unknown) => perform(),
        jitter: (seconds: number) => seconds,
        dropByPattern: vi.fn(async () => undefined),
        REDIS_TTL: 60,
        PAGE_SIZE: 10,
    };
});
vi.mock('util/notification.util', () => ({
    enqueueNotification: async (notification: { text: string; phone: string; email: string; subject: string }) => {
        fake.notifications.push(notification);
    },
    toWhatsappNumber: (code: string, phone: string) => `${code}${phone}`,
}));
vi.mock('core/emitter', () => ({ emitToUser: fake.emitToUser, emitToAll: fake.emitToAll }));
vi.mock('util/logger.util', () => ({ default: { warn: vi.fn(), error: vi.fn(), info: vi.fn() } }));

import { hashPin, matchesPin } from 'modules/authenticate/pin/pin.crypto';
import { iChange, iPin } from 'modules/authenticate/pin/pin.validation';
import type { PinAction } from 'modules/authenticate/pin/pin.validation';
import {
    changePin,
    pinStatus,
    removePin,
    requestPinOtp,
    setupPin,
    verifyPin,
    verifyPinOtp,
} from 'modules/authenticate/pin/pin.service';
import { consumeProof } from 'modules/authenticate/pin/pin.store';
import { setup as setupController } from 'modules/authenticate/pin/pin.controller';
import { verify as verifySigninOtp } from 'modules/authenticate/otp/otp.store';
import { shapeListEmployee, shapeSocketEmployee } from 'modules/employees/employees.view';
import { buildUserShape } from 'util/user.util';
import pinRoutes from 'modules/authenticate/pin/pin.routes';
import tokenRoutes from 'modules/authenticate/token/token.routes';
import { errorHandler } from 'middleware/error.middleware';

const initialVersion = new Date('2026-11-18T12:00:00.000Z');
const now = new Date('2026-11-19T12:00:00.000Z');
let initialHash: string;

beforeAll(async () => {
    initialHash = await hashPin('0123');
});

beforeEach(() => {
    vi.clearAllMocks();
    vi.useFakeTimers({ toFake: ['Date'] });
    vi.setSystemTime(now);
    fake.values.clear();
    fake.deadlines.clear();
    fake.notifications.length = 0;
    fake.deletedKeys.length = 0;
    fake.employee = {
        id: 'self',
        phone: '7000000000',
        phone_code: '+91',
        email: 'self@example.com',
        deleted_at: null,
        pin_hash: initialHash,
        locked_at: initialVersion,
    };
});

afterEach(() => {
    vi.useRealTimers();
    vi.unstubAllEnvs();
});

const requestCode = async (action: PinAction, device = 'device') => {
    await requestPinOtp('self', device, action);
    return fake.notifications.at(-1)!.text.match(/is (\d{4})/)![1]!;
};

const proofFor = async (action: PinAction, device = 'device') => {
    const code = await requestCode(action, device);
    return (await verifyPinOtp('self', device, action, code)).proof;
};

describe('PIN validation and storage', () => {
    it('accepts four-digit strings including leading zeroes and rejects numbers or other lengths', () => {
        for (const pin of ['0000', '0123', '9999']) expect(iPin.schema.safeParse({ pin }).success).toBe(true);
        for (const pin of [1234, '123', '12345', '12a4', ' 1234', '１２３４']) {
            expect(iPin.schema.safeParse({ pin }).success).toBe(false);
        }
    });

    it('requires a matching four-digit confirmation before saving a PIN', () => {
        const body = { pin: '0007', proof: 'x'.repeat(43) };
        expect(iChange.schema.safeParse({ ...body, confirm_pin: '0007' }).success).toBe(true);
        expect(iChange.schema.safeParse(body).success).toBe(false);
        for (const confirm_pin of [7, '007', '00007', '0008']) {
            const result = iChange.schema.safeParse({ ...body, confirm_pin });
            expect(result.error?.issues[0]?.path).toEqual(['confirm_pin']);
        }
    });

    it('uses salted scrypt hashes and constant-length verification', async () => {
        const second = await hashPin('0123');
        expect(second).not.toBe(initialHash);
        expect(second).toMatch(/^scrypt\$32768\$8\$1\$[a-f0-9]{32}\$[a-f0-9]{64}$/);
        await expect(matchesPin('0123', second)).resolves.toBe(true);
        await expect(matchesPin('1230', second)).resolves.toBe(false);
        await expect(matchesPin('0123', 'malformed-hash')).resolves.toBe(false);
    });

    it('sets the first PIN without storing or returning the plaintext and invalidates metadata caches', async () => {
        fake.employee!.pin_hash = null;
        fake.employee!.locked_at = null;
        await expect(setupPin('self', 'device', '0000', 'x'.repeat(43))).rejects.toMatchObject({ code: 422 });
        const proof = await proofFor('setup');
        await expect(setupPin('self', 'device', '0000', proof)).resolves.toEqual({
            pin_enabled: true,
            locked_at: now.toISOString(),
        });
        expect(fake.employee!.pin_hash).not.toBe('0000');
        await expect(matchesPin('0000', fake.employee!.pin_hash!)).resolves.toBe(true);
        expect(fake.deletedKeys).toEqual(
            expect.arrayContaining(['user:self', 'employees:self:v5', 'employees:detail:self:v5']),
        );
        await expect(setupPin('self', 'device', '9999', 'x'.repeat(43))).rejects.toMatchObject({ code: 409 });
    });

    it('allows only one concurrent initial setup, preventing replacement without an OTP', async () => {
        fake.employee!.pin_hash = null;
        fake.employee!.locked_at = null;
        const first = await proofFor('setup', 'device-a');
        const second = await proofFor('setup', 'device-b');
        const results = await Promise.allSettled([
            setupPin('self', 'device-a', '0000', first),
            setupPin('self', 'device-b', '9999', second),
        ]);
        expect(results.filter((result) => result.status === 'fulfilled')).toHaveLength(1);
        const failure = results.find((result) => result.status === 'rejected') as PromiseRejectedResult;
        expect(failure.reason).toMatchObject({ code: 409 });
        expect(fake.writes).toHaveBeenCalledOnce();
    });

    it('reads fresh metadata and exposes no hash in auth, list, or employee socket payloads', async () => {
        fake.values.set('user:self', JSON.stringify({ pin_enabled: false, locked_at: null }));
        await expect(pinStatus('self')).resolves.toEqual({
            pin_enabled: true,
            locked_at: initialVersion.toISOString(),
        });
        const employee = {
            ...fake.employee!,
            name: 'Employee',
            designation: 'Tester',
            settings: [],
            avatar_url: null,
            note: null,
        };
        for (const shaped of [shapeListEmployee(employee), shapeSocketEmployee(employee), buildUserShape(employee)]) {
            expect(shaped).toMatchObject({ pin_enabled: true, locked_at: initialVersion.toISOString() });
            expect(shaped).not.toHaveProperty('pin_hash');
        }
    });
});

describe('PIN unlock security', () => {
    it('verifies leading zeroes and supplies current metadata with a verification timestamp', async () => {
        await expect(verifyPin('self', '0123')).resolves.toEqual({
            pin_enabled: true,
            locked_at: initialVersion.toISOString(),
            verified_at: now.toISOString(),
        });
        await expect(verifyPin('self', '1230')).rejects.toMatchObject({ code: 422 });
    });

    it('limits guessing for the account and allows retries after the five-minute window', async () => {
        for (let attempt = 0; attempt < 2; attempt++) {
            await expect(verifyPin('self', '1111')).rejects.toMatchObject({ code: 422 });
        }
        await expect(verifyPin('self', '1111')).rejects.toMatchObject({
            code: 429,
            releaseAt: now.getTime() / 1000 + 300,
        });
        vi.setSystemTime(now.getTime() + 300_001);
        await expect(verifyPin('self', '0123')).resolves.toMatchObject({ pin_enabled: true });
    });

    it('blocks disabled accounts using fresh database state', async () => {
        fake.employee!.deleted_at = now;
        await expect(pinStatus('self')).rejects.toMatchObject({ code: 403 });
        await expect(verifyPin('self', '0123')).rejects.toMatchObject({ code: 403 });
        await expect(requestPinOtp('self', 'device', 'reset')).rejects.toMatchObject({ code: 403 });
        expect(fake.notifications).toHaveLength(0);
    });
});

describe('OTP verification for PIN changes', () => {
    it.each([
        ['setup', 'Setup PIN'],
        ['reset', 'Forgot PIN'],
        ['change', 'Change PIN'],
        ['remove', 'Remove PIN'],
    ] as const)('labels the %s OTP message and email subject with its action', async (action, prefix) => {
        vi.stubEnv('ORG_NAME', 'Example Org');
        if (action === 'setup') {
            fake.employee!.pin_hash = null;
            fake.employee!.locked_at = null;
        }
        const code = await requestCode(action);
        expect(fake.notifications[0]?.subject).toBe(`${prefix} — Example Org`);
        expect(fake.notifications[0]?.text).toBe(
            `${prefix}: OTP is ${code}, valid for 5 minutes — do not share it with anyone.`,
        );
    });

    it('sends to the authenticated account and keeps PIN OTPs separate from signin, other actions, and devices', async () => {
        const code = await requestCode('change');
        expect(fake.notifications[0]).toMatchObject({ phone: '+917000000000', email: 'self@example.com' });
        await expect(verifySigninOtp(fake.employee!.phone, code)).rejects.toMatchObject({ code: 401 });
        await expect(verifyPinOtp('self', 'device', 'remove', code)).rejects.toMatchObject({ code: 422 });
        await expect(verifyPinOtp('self', 'other-device', 'change', code)).rejects.toMatchObject({ code: 422 });
        await expect(verifyPinOtp('self', 'device', 'change', code)).resolves.toMatchObject({
            proof: expect.any(String),
            expires_at: now.getTime() / 1000 + 300,
        });
        await expect(verifyPinOtp('self', 'device', 'change', code)).rejects.toMatchObject({ code: 422 });
    });

    it('requires a single-use proof bound to the employee, device, and action', async () => {
        const proof = await proofFor('change');
        await expect(consumeProof('someone-else', 'device', 'change', proof)).rejects.toMatchObject({ code: 422 });
        await expect(changePin('self', 'other-device', 'change', '0000', proof)).rejects.toMatchObject({ code: 422 });
        await expect(changePin('self', 'device', 'reset', '0000', proof)).rejects.toMatchObject({ code: 422 });
        await expect(removePin('self', 'device', proof)).rejects.toMatchObject({ code: 422 });
        expect(fake.writes).not.toHaveBeenCalled();
        await expect(changePin('self', 'device', 'change', '0000', proof)).resolves.toMatchObject({
            pin_enabled: true,
        });
        await expect(matchesPin('0000', fake.employee!.pin_hash!)).resolves.toBe(true);
        await expect(changePin('self', 'device', 'change', '1234', proof)).rejects.toMatchObject({ code: 422 });
    });

    it('resets a forgotten PIN after its own OTP proof without accepting the old PIN', async () => {
        const proof = await proofFor('reset');
        await changePin('self', 'device', 'reset', '9876', proof);
        await expect(verifyPin('self', '0123')).rejects.toMatchObject({ code: 422 });
        await expect(verifyPin('self', '9876')).resolves.toMatchObject({ pin_enabled: true });
    });

    it('removes the PIN only after its own OTP proof and retains an updated version for other devices', async () => {
        await expect(removePin('self', 'device', 'x'.repeat(43))).rejects.toMatchObject({ code: 422 });
        const proof = await proofFor('remove');
        await expect(removePin('self', 'device', proof)).resolves.toEqual({
            pin_enabled: false,
            locked_at: now.toISOString(),
        });
        expect(fake.employee!.pin_hash).toBeNull();
        await expect(pinStatus('self')).resolves.toEqual({ pin_enabled: false, locked_at: now.toISOString() });
        await expect(verifyPin('self', '0123')).rejects.toMatchObject({ code: 409 });
    });

    it('expires recovery proofs after five minutes', async () => {
        const proof = await proofFor('remove');
        vi.setSystemTime(now.getTime() + 300_001);
        await expect(removePin('self', 'device', proof)).rejects.toMatchObject({ code: 422, expired: true });
        expect(fake.writes).not.toHaveBeenCalled();
    });

    it('rejects OTPs and proofs issued before a PIN change on another device', async () => {
        const code = await requestCode('reset');
        fake.employee!.locked_at = now;
        await expect(verifyPinOtp('self', 'device', 'reset', code)).rejects.toMatchObject({ code: 409 });

        const proof = await proofFor('remove');
        fake.employee!.locked_at = new Date(now.getTime() + 1);
        await expect(removePin('self', 'device', proof)).rejects.toMatchObject({ code: 409 });
        expect(fake.writes).not.toHaveBeenCalled();
    });

    it('replaces PIN OTPs and caps requests per feature and device for five minutes', async () => {
        const previous = await requestCode('change');
        await requestPinOtp('self', 'device', 'change');
        const latest = fake.notifications.at(-1)!.text.match(/is (\d{4})/)![1]!;
        expect(latest).not.toBe(previous);
        await expect(verifyPinOtp('self', 'device', 'change', previous)).rejects.toMatchObject({ code: 422 });
        await expect(verifyPinOtp('self', 'device', 'change', latest)).resolves.toHaveProperty('proof');
        await requestPinOtp('self', 'device', 'change');
        await expect(requestPinOtp('self', 'device', 'change')).rejects.toMatchObject({
            code: 429,
            releaseAt: now.getTime() / 1000 + 300,
        });
        await requestCode('reset');
        await requestCode('remove');
        await requestCode('change', 'other-device');
    });

    it('blocks verification and generation after three incorrect PIN OTP entries', async () => {
        const code = await requestCode('change');
        const wrong = code === '0000' ? '1111' : '0000';
        for (let attempt = 0; attempt < 2; attempt++) {
            await expect(verifyPinOtp('self', 'device', 'change', wrong)).rejects.toMatchObject({ code: 422 });
        }
        await expect(verifyPinOtp('self', 'device', 'change', wrong)).rejects.toMatchObject({ code: 429 });
        await expect(requestPinOtp('self', 'device', 'change')).rejects.toMatchObject({ code: 429 });
    });
});

describe('self PIN controller', () => {
    it('ignores another employee id in the request and broadcasts metadata only to the authenticated user', async () => {
        fake.employee!.pin_hash = null;
        fake.employee!.locked_at = null;
        const response = {
            status: vi.fn().mockReturnThis(),
            json: vi.fn().mockReturnThis(),
        };
        const proof = await proofFor('setup');
        await setupController(
            {
                user: { id: 'self' },
                decoded: { device: 'device' },
                body: { employee_id: 'someone-else', pin: '0000', proof },
            } as unknown as Request,
            response as unknown as Response,
        );
        expect(fake.employee!.id).toBe('self');
        expect(fake.emitToUser).toHaveBeenCalledExactlyOnceWith('self', 'employees:pin:modify', {
            pin_enabled: true,
            locked_at: now.toISOString(),
        });
        expect(fake.emitToAll).not.toHaveBeenCalled();
        expect(response.json).toHaveBeenCalledWith({
            success: true,
            message: 'PIN set.',
            data: { pin_enabled: true, locked_at: now.toISOString() },
        });
    });
});

describe('authenticated self PIN HTTP routes', () => {
    interface PinReply {
        success: boolean;
        data: {
            pin_enabled?: boolean;
            locked_at?: string | null;
            proof?: string;
            expires_at?: number;
            expired?: boolean;
            employee?: unknown;
        };
    }
    let server: Server;
    let origin: string;

    beforeAll(async () => {
        const app = express();
        app.use(express.json());
        app.use((req, _res, next) => {
            req.cookies = Object.fromEntries(
                (req.headers.cookie ?? '')
                    .split(';')
                    .filter(Boolean)
                    .map((part) => {
                        const index = part.indexOf('=');
                        return [part.slice(0, index).trim(), part.slice(index + 1)];
                    }),
            );
            next();
        });
        app.use('/api/v1/authenticate/pin', pinRoutes);
        app.use('/api/v1/authenticate/token', tokenRoutes);
        app.use((_req, res) => res.status(404).json({ success: false }));
        app.use(errorHandler);
        server = app.listen(0, '127.0.0.1');
        await once(server, 'listening');
        origin = `http://127.0.0.1:${(server.address() as AddressInfo).port}/api/v1/authenticate`;
    });

    afterAll(async () => {
        const closed = new Promise<void>((resolve, reject) =>
            server.close((error) => (error ? reject(error) : resolve())),
        );
        server.closeAllConnections();
        await closed;
    });

    beforeEach(() => {
        vi.stubEnv('JWT_ACCESS_SECRET', 'pin-route-access-secret');
        vi.stubEnv('JWT_REFRESH_SECRET', 'pin-route-refresh-secret');
        fake.values.set(
            'user:self',
            JSON.stringify({
                id: 'self',
                name: 'Employee',
                phone: '7000000000',
                designation: 'Tester',
                note: '',
                is_owner: false,
                deleted_at: null,
                pin_enabled: false,
                locked_at: null,
                activity: { status: 'OFFLINE', expires_at: null },
            }),
        );
        fake.values.set('perms:self', JSON.stringify([]));
    });

    const request = async (
        route: string,
        body?: object,
        options: {
            method?: string;
            authenticated?: boolean;
            csrf?: boolean;
            headers?: Record<string, string>;
        } = {},
    ) => {
        const method = options.method ?? (body ? 'POST' : 'GET');
        const type = route === '/token/refresh' ? 'refresh' : 'access';
        const token = jwt.sign(
            { id: 'self', device: 'device', type },
            process.env[type === 'refresh' ? 'JWT_REFRESH_SECRET' : 'JWT_ACCESS_SECRET']!,
        );
        if (type === 'refresh') fake.values.set('refresh:self:device', token);
        const cookies: string[] = [];
        if (options.authenticated !== false) cookies.push(`${type}=${token}`);
        if (options.csrf !== false) cookies.push('csrf=pin-csrf');
        const response = await fetch(`${origin}${route.startsWith('/token/') ? route : `/pin${route}`}`, {
            method,
            headers: {
                'Content-Type': 'application/json',
                Cookie: cookies.join('; '),
                ...(options.csrf !== false ? { 'X-CSRF-Token': 'pin-csrf' } : {}),
                ...options.headers,
            },
            ...(body ? { body: JSON.stringify(body) } : {}),
        });
        return { response, body: (await response.json()) as PinReply };
    };

    it('requires real authentication and matching CSRF tokens before PIN operations', async () => {
        expect((await request('/verify', { pin: '0123' }, { authenticated: false })).response.status).toBe(401);
        expect((await request('/verify', { pin: '0123' }, { csrf: false })).response.status).toBe(403);
        expect(
            (await request('/verify', { pin: '0123' }, { headers: { 'X-CSRF-Token': 'wrong' } })).response.status,
        ).toBe(403);
        expect(fake.writes).not.toHaveBeenCalled();
        expect(fake.values.has('pin:attempts:self')).toBe(false);
    });

    it('revokes a session using only its refresh cookie when the access cookie is unavailable', async () => {
        const refresh = jwt.sign({ id: 'self', device: 'device', type: 'refresh' }, process.env.JWT_REFRESH_SECRET!);
        fake.values.set('refresh:self:device', refresh);
        const cookies = { Cookie: `refresh=${refresh}; csrf=pin-csrf` };
        const { response } = await request('/token/refresh/revoke', {}, { headers: cookies });
        expect(response.status).toBe(200);
        expect(response.headers.get('set-cookie')).toContain('refresh=;');
        expect(fake.values.has('refresh:self:device')).toBe(false);
        const retry = await fetch(`${origin}/token/refresh`, {
            method: 'POST',
            headers: { ...cookies, 'X-CSRF-Token': 'pin-csrf' },
        });
        expect(retry.status).toBe(401);
    });

    it('returns 404 for the former PIN status route', async () => {
        expect((await request('/status')).response.status).toBe(404);
    });

    it('allows self setup/change/reset/removal without EMPLOYEES permission and ignores target ids', async () => {
        fake.employee!.pin_hash = null;
        fake.employee!.locked_at = null;
        expect((await request('/setup', { pin: '0000' })).response.status).toBe(422);
        expect((await request('/otp/request', { action: 'setup' })).response.status).toBe(200);
        const setupOtp = fake.notifications.at(-1)!.text.match(/is (\d{4})/)![1]!;
        const setupProof = await request('/otp/verify', { action: 'setup', otp: setupOtp });
        expect(setupProof.response.status).toBe(200);
        const mismatched = await request('/setup', {
            pin: '0000',
            confirm_pin: '0001',
            proof: setupProof.body.data.proof,
        });
        expect(mismatched.response.status).toBe(422);
        const setup = await request('/setup', {
            pin: '0000',
            confirm_pin: '0000',
            proof: setupProof.body.data.proof,
            employee_id: 'someone-else',
        });
        expect(setup.response.status).toBe(200);
        expect(setup.body.data).toEqual({ pin_enabled: true, locked_at: now.toISOString() });
        const initial = Date.parse(setup.body.data.locked_at!);
        expect((await request('/verify', { pin: '0000' })).response.status).toBe(200);

        const versions = [initial];
        for (const action of ['change', 'reset', 'remove'] as const) {
            const sent = await request('/otp/request', { action });
            expect(sent.response.status).toBe(200);
            const otp = fake.notifications.at(-1)!.text.match(/is (\d{4})/)![1]!;
            const verified = await request('/otp/verify', { action, otp });
            expect(verified.response.status).toBe(200);
            const changed = await request(`/${action}`, {
                proof: verified.body.data.proof,
                ...(action === 'remove' ? {} : { pin: '0123', confirm_pin: '0123' }),
                employee_id: 'someone-else',
            });
            expect(changed.response.status).toBe(200);
            expect(changed.body.data.pin_enabled).toBe(action !== 'remove');
            expect(changed.body.data).not.toHaveProperty('pin_hash');
            versions.push(Date.parse(changed.body.data.locked_at!));
        }
        expect(versions.every((version, index) => index === 0 || version > versions[index - 1]!)).toBe(true);
        expect(fake.employee!.id).toBe('self');
        expect(fake.employee!.pin_hash).toBeNull();
        expect(fake.values.get('perms:self')).toBe('[]');
        expect(fake.emitToAll).not.toHaveBeenCalled();
    });

    it('returns domain422 for wrong PIN/OTP/proofs so one request counts as one guess', async () => {
        const wrong = await request('/verify', { pin: '1111' });
        expect(wrong.response.status).toBe(422);
        expect(wrong.response.headers.get('set-cookie')).toBeNull();
        expect(fake.values.get('pin:attempts:self')).toBe('1');
        const missingProof = await request('/remove', { proof: 'x'.repeat(43) });
        expect(missingProof.response.status).toBe(422);
        expect(missingProof.body.data).toEqual({ expired: true });
        expect((await request('/otp/verify', { action: 'remove', otp: '0000' })).response.status).toBe(422);
        expect((await request('/verify', { pin: '012' })).response.status).toBe(422);
        expect(fake.values.get('pin:attempts:self')).toBe('1');
    });

    it('returns current PIN metadata on session refresh even when cached auth metadata is stale', async () => {
        const refresh = await request('/token/refresh', {});
        expect(refresh.response.status).toBe(200);
        expect(refresh.body.data.employee).toMatchObject({
            pin_enabled: true,
            locked_at: initialVersion.toISOString(),
        });
        const encoded = JSON.stringify(refresh.body);
        expect(encoded).not.toContain('pin_hash');
        expect(encoded).not.toContain(initialHash);
    });
});
