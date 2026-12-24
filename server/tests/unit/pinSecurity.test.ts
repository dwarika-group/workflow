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
    refreshEmployeeCache: vi.fn(async () => undefined),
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
                          records: [],
                          settings: [],
                          note: null,
                      }
                    : null,
            findMany: async ({ select }: { select?: { settings?: unknown } } = {}) =>
                fake.employee
                    ? [
                          select?.settings
                              ? {
                                    ...fake.employee,
                                    name: 'Employee',
                                    designation: 'Tester',
                                    records: [],
                                    settings: [],
                                    permissions: [],
                                    activities: [],
                                }
                              : { id: fake.employee.id, activities: [] },
                      ]
                    : [],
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
                if (keys === 5) {
                    const [attempts, block, budget, recent, ...values] = args.map(String);
                    const item = () => JSON.parse(get(key) ?? 'null') as { code: string; version: string } | null;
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
                        while (issued.includes(code) || item()?.code === code) {
                            next = (next + 1) % 10_000;
                            code = String(next).padStart(4, '0');
                        }
                        fake.values.set(key, JSON.stringify({ code, version: metadata }));
                        fake.values.set(recent!, JSON.stringify([...issued, code]));
                        for (const entry of [key, recent!]) fake.deadlines.set(entry, deadline);
                        return [2, code];
                    }
                    const [input, now, ttl, max] = values;
                    const stored = item();
                    if (stored === null) return [1];
                    if (input === stored.code) {
                        await del(key, attempts!);
                        return [3, stored.version ?? 'null'];
                    }
                    const count = Number(get(attempts!) ?? 0) + 1;
                    fake.values.set(attempts!, String(count));
                    if (count < Number(max)) return [2];
                    const releaseAt = Number(now) + Number(ttl);
                    fake.values.set(block!, String(releaseAt));
                    fake.deadlines.set(block!, releaseAt * 1000);
                    await del(key, attempts!);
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
        dropKeys: async (keys: string[]) => {
            if (keys.length) await del(...keys);
        },
    };
});
vi.mock('util/notification.util', () => ({
    enqueueNotification: async (notification: { text: string; phone: string; email: string; subject: string }) => {
        fake.notifications.push(notification);
    },
    toWhatsappNumber: (code: string, phone: string) => `${code}${phone}`,
}));
vi.mock('modules/employees/employees.cache', () => ({ refreshEmployeeCache: fake.refreshEmployeeCache }));
vi.mock('modules/storage/storage.service', () => ({
    readStorageSummary: async () => ({ enabled: false, limit: 0, used: 0, left: 0, max: 0 }),
}));
vi.mock('core/emitter', () => ({ emitToUser: fake.emitToUser, emitToAll: fake.emitToAll }));
vi.mock('util/logger.util', () => ({ default: { warn: vi.fn(), error: vi.fn(), info: vi.fn() } }));

import { encodeRedisRecord } from 'config/redisRecord.config';
import { hashPin, matchesPin } from 'modules/authenticate/pin/pin.crypto';
import { iPin, iReset } from 'modules/authenticate/pin/pin.validation';
import type { PinAction } from 'modules/authenticate/pin/pin.validation';
import {
    pinStatus,
    removePin,
    requestPinOtp,
    resetPin,
    verifyPin,
    verifyPinOtp,
} from 'modules/authenticate/pin/pin.service';
import { consumeProof } from 'modules/authenticate/pin/pin.store';
import { reset as resetController } from 'modules/authenticate/pin/pin.controller';
import { issueCode, LOGIN_OTP_SCOPE, verify as verifySigninOtp } from 'modules/authenticate/otp/otp.store';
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
    return (await verifyPinOtp('self', device, action, code)).verification;
};

describe('PIN validation and storage', () => {
    it('accepts four-digit strings including leading zeroes and rejects numbers or other lengths', () => {
        for (const pin of ['0000', '0123', '9999']) expect(iPin.schema.safeParse({ pin }).success).toBe(true);
        for (const pin of [1234, '123', '12345', '12a4', ' 1234', '１２３４']) {
            expect(iPin.schema.safeParse({ pin }).success).toBe(false);
        }
    });

    it('requires two matching integer PIN entries and OTP verification before saving a PIN', () => {
        const verification = 'x'.repeat(43);
        for (const entry of [0, 7, 9999]) {
            expect(iReset.schema.safeParse({ pin: { entry_1: entry, entry_2: entry }, verification }).success).toBe(
                true,
            );
        }
        expect(iReset.schema.safeParse({ pin: { entry_1: 7, entry_2: 7 } }).success).toBe(false);
        for (const entry of [undefined, '0007', -1, 7.5, 10000, 8]) {
            const result = iReset.schema.safeParse({ pin: { entry_1: 7, entry_2: entry }, verification });
            expect(result.error?.issues[0]?.path).toEqual(['pin', 'entry_2']);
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

    it('sets the first PIN through reset without storing or returning the plaintext and invalidates metadata caches', async () => {
        fake.employee!.pin_hash = null;
        fake.employee!.locked_at = null;
        await expect(resetPin('self', 'device', '0000', 'x'.repeat(43))).rejects.toMatchObject({ code: 422 });
        const proof = await proofFor('RESET');
        await expect(resetPin('self', 'device', '0000', proof)).resolves.toEqual({
            created: true,
            metadata: { locked_at: now.toISOString() },
        });
        expect(fake.employee!.pin_hash).not.toBe('0000');
        await expect(matchesPin('0000', fake.employee!.pin_hash!)).resolves.toBe(true);
        expect(fake.deletedKeys).toEqual(expect.arrayContaining(['v1:authenticate:user:item:self']));
        expect(fake.refreshEmployeeCache).toHaveBeenCalledWith('self');
        await expect(resetPin('self', 'device', '9999', proof)).rejects.toMatchObject({ code: 422 });
    });

    it('allows only one of two concurrent resets, preventing replacement without a fresh OTP', async () => {
        fake.employee!.pin_hash = null;
        fake.employee!.locked_at = null;
        const first = await proofFor('RESET', 'device-a');
        const second = await proofFor('RESET', 'device-b');
        const results = await Promise.allSettled([
            resetPin('self', 'device-a', '0000', first),
            resetPin('self', 'device-b', '9999', second),
        ]);
        expect(results.filter((result) => result.status === 'fulfilled')).toHaveLength(1);
        const failure = results.find((result) => result.status === 'rejected') as PromiseRejectedResult;
        expect(failure.reason).toMatchObject({ code: 409 });
        expect(fake.writes).toHaveBeenCalledOnce();
    });

    it('reads fresh metadata and exposes no hash in auth, list, or employee socket payloads', async () => {
        fake.values.set(
            'v1:authenticate:user:item:self',
            encodeRedisRecord('v1:authenticate:user:item:self', { locked_at: null }),
        );
        await expect(pinStatus('self')).resolves.toEqual({
            locked_at: initialVersion.toISOString(),
        });
        const employee = {
            ...fake.employee!,
            name: 'Employee',
            designation: 'Tester',
            settings: [],
            records: [],
            note: null,
        };
        for (const shaped of [shapeListEmployee(employee), shapeSocketEmployee(employee), buildUserShape(employee)]) {
            expect(shaped).toMatchObject({ locked_at: initialVersion.toISOString() });
            expect(shaped).not.toHaveProperty('pin_hash');
        }
    });
});

describe('PIN unlock security', () => {
    it('verifies leading zeroes and supplies the current PIN revision', async () => {
        await expect(verifyPin('self', '0123')).resolves.toEqual({
            locked_at: initialVersion.toISOString(),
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
        await expect(verifyPin('self', '0123')).resolves.toHaveProperty('locked_at');
    });

    it('blocks disabled accounts using fresh database state', async () => {
        fake.employee!.deleted_at = now;
        await expect(pinStatus('self')).rejects.toMatchObject({ code: 403 });
        await expect(verifyPin('self', '0123')).rejects.toMatchObject({ code: 403 });
        await expect(requestPinOtp('self', 'device', 'RESET')).rejects.toMatchObject({ code: 403 });
        expect(fake.notifications).toHaveLength(0);
    });
});

describe('OTP verification for PIN changes', () => {
    it.each([
        ['RESET', false, 'Setup PIN'],
        ['RESET', true, 'Reset PIN'],
        ['REMOVE', true, 'Remove PIN'],
    ] as const)('labels the %s OTP (PIN already set: %s) as %s', async (action, hasPin, prefix) => {
        vi.stubEnv('ORG_NAME', 'Example Org');
        if (!hasPin) {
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
        const code = await requestCode('RESET');
        expect(fake.notifications[0]).toMatchObject({ phone: '+917000000000', email: 'self@example.com' });
        await expect(verifySigninOtp(LOGIN_OTP_SCOPE(fake.employee!.phone), code)).rejects.toMatchObject({
            code: 401,
        });
        await expect(verifyPinOtp('self', 'device', 'REMOVE', code)).rejects.toMatchObject({ code: 422 });
        await expect(verifyPinOtp('self', 'other-device', 'RESET', code)).rejects.toMatchObject({ code: 422 });
        await expect(verifyPinOtp('self', 'device', 'RESET', code)).resolves.toMatchObject({
            verification: expect.any(String),
            expires_at: now.getTime() / 1000 + 300,
        });
        await expect(verifyPinOtp('self', 'device', 'RESET', code)).rejects.toMatchObject({ code: 422 });
    });

    it('requires a single-use proof bound to the employee, device, and action', async () => {
        const proof = await proofFor('RESET');
        await expect(consumeProof('someone-else', 'device', 'RESET', proof)).rejects.toMatchObject({ code: 422 });
        await expect(resetPin('self', 'other-device', '0000', proof)).rejects.toMatchObject({ code: 422 });
        await expect(removePin('self', 'device', proof)).rejects.toMatchObject({ code: 422 });
        expect(fake.writes).not.toHaveBeenCalled();
        await expect(resetPin('self', 'device', '0000', proof)).resolves.toMatchObject({ created: false });
        await expect(matchesPin('0000', fake.employee!.pin_hash!)).resolves.toBe(true);
        await expect(resetPin('self', 'device', '1234', proof)).rejects.toMatchObject({ code: 422 });
    });

    it('resets a forgotten PIN after its own OTP proof without accepting the old PIN', async () => {
        const proof = await proofFor('RESET');
        await resetPin('self', 'device', '9876', proof);
        await expect(verifyPin('self', '0123')).rejects.toMatchObject({ code: 422 });
        await expect(verifyPin('self', '9876')).resolves.toHaveProperty('locked_at');
    });

    it('removes the PIN only after its own OTP proof and retains an updated version for other devices', async () => {
        await expect(removePin('self', 'device', 'x'.repeat(43))).rejects.toMatchObject({ code: 422 });
        const proof = await proofFor('REMOVE');
        await expect(removePin('self', 'device', proof)).resolves.toEqual({
            updated_at: now.toISOString(),
        });
        expect(fake.employee!.pin_hash).toBeNull();
        await expect(pinStatus('self')).resolves.toEqual({});
        await expect(verifyPin('self', '0123')).rejects.toMatchObject({ code: 409 });
    });

    it('expires recovery proofs after five minutes', async () => {
        const proof = await proofFor('REMOVE');
        vi.setSystemTime(now.getTime() + 300_001);
        await expect(removePin('self', 'device', proof)).rejects.toMatchObject({ code: 422, expired: true });
        expect(fake.writes).not.toHaveBeenCalled();
    });

    it('rejects OTPs and proofs issued before a PIN change on another device', async () => {
        const code = await requestCode('RESET');
        fake.employee!.locked_at = now;
        await expect(verifyPinOtp('self', 'device', 'RESET', code)).rejects.toMatchObject({ code: 409 });

        const proof = await proofFor('REMOVE');
        fake.employee!.locked_at = new Date(now.getTime() + 1);
        await expect(removePin('self', 'device', proof)).rejects.toMatchObject({ code: 409 });
        expect(fake.writes).not.toHaveBeenCalled();
    });

    it('replaces PIN OTPs and caps requests at three per account across actions and devices', async () => {
        const previous = await requestCode('RESET');
        await requestPinOtp('self', 'device', 'RESET');
        const latest = fake.notifications.at(-1)!.text.match(/is (\d{4})/)![1]!;
        expect(latest).not.toBe(previous);
        await expect(verifyPinOtp('self', 'device', 'RESET', previous)).rejects.toMatchObject({ code: 422 });
        await expect(verifyPinOtp('self', 'device', 'RESET', latest)).resolves.toHaveProperty('verification');
        await requestCode('REMOVE', 'other-device');
        for (const [action, device] of [
            ['RESET', 'device'],
            ['REMOVE', 'device'],
            ['RESET', 'other-device'],
        ] as const) {
            await expect(requestPinOtp('self', device, action)).rejects.toMatchObject({
                code: 429,
                releaseAt: now.getTime() / 1000 + 300,
            });
        }
        await expect(issueCode(LOGIN_OTP_SCOPE(fake.employee!.phone))).resolves.toHaveProperty('code');
        vi.setSystemTime(now.getTime() + 300_001);
        await requestCode('RESET');
    });

    it('blocks verification and generation after three incorrect PIN OTP entries across actions and devices', async () => {
        const codes = [await requestCode('RESET'), await requestCode('REMOVE', 'other-device')];
        const wrong = ['0000', '1111', '2222'].find((candidate) => !codes.includes(candidate))!;
        for (let attempt = 0; attempt < 2; attempt++) {
            await expect(verifyPinOtp('self', 'device', 'RESET', wrong)).rejects.toMatchObject({ code: 422 });
        }
        await expect(verifyPinOtp('self', 'other-device', 'REMOVE', wrong)).rejects.toMatchObject({ code: 429 });
        await expect(verifyPinOtp('self', 'other-device', 'REMOVE', codes[1]!)).rejects.toMatchObject({ code: 429 });
        await expect(requestPinOtp('self', 'device', 'RESET')).rejects.toMatchObject({ code: 429 });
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
        const proof = await proofFor('RESET', 'session');
        await resetController(
            {
                user: { id: 'self' },
                decoded: { sid: 'session' },
                body: { employee_id: 'someone-else', pin: { entry_1: 0, entry_2: 0 }, verification: proof },
            } as unknown as Request,
            response as unknown as Response,
        );
        expect(fake.employee!.id).toBe('self');
        expect(fake.emitToUser).toHaveBeenCalledExactlyOnceWith('self', 'employees:pin:modify', {
            locked_at: now.toISOString(),
        });
        expect(fake.emitToAll).not.toHaveBeenCalled();
        expect(response.json).toHaveBeenCalledWith({
            success: true,
            message: 'PIN set up successfully.',
            data: { locked_at: now.toISOString() },
        });
    });
});

describe('authenticated self PIN HTTP routes', () => {
    interface PinReply {
        success: boolean;
        message?: string;
        data: {
            locked_at?: string;
            verification?: string;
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
            'v1:authenticate:user:item:self',
            encodeRedisRecord('v1:authenticate:user:item:self', {
                id: 'self',
                name: 'Employee',
                phone: '7000000000',
                phone_code: '+91',
                designation: 'Tester',
                note: '',
                is_owner: false,
                deleted_at: null,
                locked_at: initialVersion.toISOString(),
                activity: { status: 'OFFLINE', expires_at: null },
            }),
        );
        fake.values.set(
            'v1:authenticate:permissions:item:self',
            encodeRedisRecord('v1:authenticate:permissions:item:self', []),
        );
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
            { sub: 'self', aud: 'EMPLOYEES', sid: 'session', tty: type.toUpperCase() },
            process.env[type === 'refresh' ? 'JWT_REFRESH_SECRET' : 'JWT_ACCESS_SECRET']!,
        );
        if (type === 'refresh') fake.values.set('v1:authenticate:token:refresh:self:session', token);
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
        expect((await request('/ping', {}, { authenticated: false })).response.status).toBe(401);
        expect((await request('/ping', {}, { csrf: false })).response.status).toBe(403);
        expect(fake.writes).not.toHaveBeenCalled();
        expect(fake.values.has('v1:authenticate:pin:attempts:self')).toBe(false);
    });

    it('returns 404 for the former revoke route', async () => {
        expect((await request('/token/refresh/revoke', {})).response.status).toBe(404);
    });

    const revokeTokens = () => {
        const session = { sub: 'self', aud: 'EMPLOYEES', sid: 'session' };
        const access = (overrides: object = {}, expiresIn = 60) =>
            jwt.sign({ ...session, tty: 'ACCESS', ...overrides }, process.env.JWT_ACCESS_SECRET!, { expiresIn });
        const refresh = jwt.sign({ ...session, tty: 'REFRESH' }, process.env.JWT_REFRESH_SECRET!);
        fake.values.set('v1:authenticate:token:refresh:self:session', refresh);
        return { access, refresh };
    };

    it('requires both valid cookies from the same session before revoking', async () => {
        const { access, refresh } = revokeTokens();
        const invalidPairs = [
            '',
            `access=${access()}`,
            `refresh=${refresh}`,
            `access=${access({}, -1)}; refresh=${refresh}`,
            `access=${access()}; refresh=invalid-token`,
            `access=${access({ sid: 'other-session' })}; refresh=${refresh}`,
        ];
        for (const pair of invalidPairs) {
            const { response } = await request('/token/revoke', {}, { headers: { Cookie: `csrf=pin-csrf; ${pair}` } });
            expect(response.status).toBe(401);
            expect(response.headers.getSetCookie()).toEqual([]);
            expect(fake.values.get('v1:authenticate:token:refresh:self:session')).toBe(refresh);
        }
    });

    it('rejects revoke for a deactivated employee through the access middleware', async () => {
        const { access, refresh } = revokeTokens();
        fake.employee!.deleted_at = now;
        fake.values.delete('v1:authenticate:user:item:self');
        const { response } = await request(
            '/token/revoke',
            {},
            {
                headers: { Cookie: `access=${access()}; refresh=${refresh}; csrf=pin-csrf` },
            },
        );
        expect(response.status).toBe(401);
        expect(fake.values.get('v1:authenticate:token:refresh:self:session')).toBe(refresh);
    });

    it('revokes the device session and clears auth cookies when both tokens are valid', async () => {
        const { access, refresh } = revokeTokens();
        const cookies = { Cookie: `access=${access()}; refresh=${refresh}; csrf=pin-csrf` };
        const { response } = await request('/token/revoke', {}, { headers: cookies });
        expect(response.status).toBe(200);
        expect(response.headers.getSetCookie()).toEqual(
            expect.arrayContaining([
                expect.stringMatching(/^refresh=; Path=\/api\/v1\/authenticate\/token;/),
                expect.stringMatching(/^refresh=; Path=\/api\/v1\/authenticate\/token\/refresh;/),
                expect.stringMatching(/^refresh=; Path=\/api\/v1\/authenticate\/token\/revoke;/),
            ]),
        );
        expect(fake.values.has('v1:authenticate:token:refresh:self:session')).toBe(false);
        expect((await request('/verify', { pin: '0000' }, { headers: cookies })).response.status).toBe(401);
        const retry = await fetch(`${origin}/token/refresh`, {
            method: 'POST',
            headers: { ...cookies, 'X-CSRF-Token': 'pin-csrf' },
        });
        expect(retry.status).toBe(401);
    });

    it.each(['reset', 'SETUP', 'CHANGE', 'PIN_RESET'])(
        'rejects invalid PIN OTP action %s at both endpoints',
        async (action) => {
            expect((await request('/otp/request', { action })).response.status).toBe(422);
            expect((await request('/otp/verify', { action, otp: '0123' })).response.status).toBe(422);
            expect(fake.notifications).toHaveLength(0);
        },
    );

    it('returns 404 for the former PIN status route', async () => {
        expect((await request('/status')).response.status).toBe(404);
    });

    it('allows self setup, change and removal without EMPLOYEES permission and ignores target ids', async () => {
        fake.employee!.pin_hash = null;
        fake.employee!.locked_at = null;
        expect((await request('/reset', { pin: '0000' })).response.status).toBe(422);
        for (const path of ['/setup', '/change']) expect((await request(path, {})).response.status).toBe(404);
        const setupRequest = await request('/otp/request', { action: 'RESET' });
        expect(setupRequest.response.status).toBe(200);
        expect(setupRequest.body.message).toBe('Enter the code sent.');
        const setupOtp = fake.notifications.at(-1)!.text.match(/is (\d{4})/)![1]!;
        const setupProof = await request('/otp/verify', { action: 'RESET', otp: setupOtp });
        expect(setupProof.response.status).toBe(200);
        expect(setupProof.body.message).toBe('OTP verified successfully.');
        const mismatched = await request('/reset', {
            pin: { entry_1: 0, entry_2: 1 },
            verification: setupProof.body.data.verification,
        });
        expect(mismatched.response.status).toBe(422);
        const setup = await request('/reset', {
            pin: { entry_1: 0, entry_2: 0 },
            verification: setupProof.body.data.verification,
            employee_id: 'someone-else',
        });
        expect(setup.response.status).toBe(200);
        expect(setup.body.message).toBe('PIN set up successfully.');
        expect(setup.body.data).toEqual({ locked_at: now.toISOString() });
        const initial = Date.parse(setup.body.data.locked_at!);
        const unlock = await request('/verify', { pin: '0000' });
        expect(unlock.response.status).toBe(200);
        expect(unlock.body.message).toBe('App unlocked successfully.');
        expect(unlock.body.data).toEqual({ locked_at: setup.body.data.locked_at });

        const versions = [initial];
        for (const [action, path, message] of [
            ['RESET', '/reset', 'PIN changed successfully.'],
            ['REMOVE', '/remove', 'PIN removed successfully.'],
        ] as const) {
            const sent = await request('/otp/request', { action });
            expect(sent.response.status).toBe(200);
            const otp = fake.notifications.at(-1)!.text.match(/is (\d{4})/)![1]!;
            const verified = await request('/otp/verify', { action, otp });
            expect(verified.response.status).toBe(200);
            const changed = await request(path, {
                verification: verified.body.data.verification,
                ...(action === 'REMOVE' ? {} : { pin: { entry_1: 123, entry_2: 123 } }),
                employee_id: 'someone-else',
            });
            expect(changed.response.status).toBe(200);
            expect(changed.body.message).toBe(message);
            if (action === 'REMOVE') {
                expect(changed.body).toEqual({ success: true, message });
                const updatedAt = fake.employee!.locked_at!;
                expect(fake.emitToUser).toHaveBeenLastCalledWith('self', 'employees:pin:modify', {
                    updated_at: updatedAt.toISOString(),
                });
                versions.push(updatedAt.getTime());
            } else {
                expect(changed.body.data).toEqual({ locked_at: fake.employee!.locked_at!.toISOString() });
                versions.push(Date.parse(changed.body.data.locked_at!));
            }
        }
        expect(versions.every((version, index) => index === 0 || version > versions[index - 1]!)).toBe(true);
        expect(fake.employee!.id).toBe('self');
        expect(fake.employee!.pin_hash).toBeNull();
        expect(fake.values.has('v1:authenticate:permissions:item:self')).toBe(true);
        expect(fake.emitToAll).not.toHaveBeenCalled();
    });

    it('returns domain422 for wrong PIN/OTP/proofs so one request counts as one guess', async () => {
        const wrong = await request('/verify', { pin: '1111' });
        expect(wrong.response.status).toBe(422);
        expect(wrong.response.headers.get('set-cookie')).toBeNull();
        expect(fake.values.get('v1:authenticate:pin:attempts:self')).toBe('1');
        const missingProof = await request('/remove', { verification: 'x'.repeat(43) });
        expect(missingProof.response.status).toBe(422);
        expect(missingProof.body.data).toEqual({ expired: true });
        expect((await request('/otp/verify', { action: 'REMOVE', otp: '0000' })).response.status).toBe(422);
        expect((await request('/verify', { pin: '012' })).response.status).toBe(422);
        expect(fake.values.get('v1:authenticate:pin:attempts:self')).toBe('1');
    });

    it('returns the registry profile with current PIN metadata on session refresh', async () => {
        const { readSessionEmployee } = await import('modules/employees/employees.service');
        const refresh = await request('/token/refresh', {});
        expect(refresh.response.status).toBe(200);
        expect(refresh.body.data.employee).toMatchObject({ id: 'self', locked_at: initialVersion.toISOString() });
        expect(refresh.body.data).not.toHaveProperty('employee_id');
        const account = {
            id: 'self',
            name: 'Employee',
            phone: '1234567890',
            phone_code: '+91',
            designation: '',
            is_owner: false,
            note: '',
            activity: { status: 'OFFLINE' as const, expires_at: null },
        };
        await expect(readSessionEmployee(account)).resolves.toMatchObject({
            locked_at: initialVersion.toISOString(),
        });
        fake.employee!.pin_hash = null;
        const { refreshCachedItems } = await import('util/cacheItems.util');
        const { EMPLOYEE_ITEM_KEY } = await import('modules/employees/employees.constants');
        const { findRegistryByIds } = await import('modules/employees/employees.model');
        const { shapeListEmployee } = await import('modules/employees/employees.view');
        await refreshCachedItems(EMPLOYEE_ITEM_KEY, ['self'], findRegistryByIds, shapeListEmployee);
        const afterRemoval = await readSessionEmployee(account);
        expect(afterRemoval).not.toHaveProperty('locked_at');
        const encoded = JSON.stringify(refresh.body);
        expect(encoded).not.toContain('pin_hash');
        expect(encoded).not.toContain(initialHash);
    });
});
