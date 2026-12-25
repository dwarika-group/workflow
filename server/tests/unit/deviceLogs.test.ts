import { beforeEach, describe, expect, it, vi } from 'vitest';

const mocks = vi.hoisted(() => {
    const rooms = new Map<string, number>();
    const deviceEmits: { room: string; event: string; payload?: unknown }[] = [];
    const userEmits: { room: string; event: string; payload: unknown }[] = [];
    const state = { deviceConnected: true, deviceReplies: [true] as unknown[], permission: 'WRITE' as string | null };
    return { rooms, deviceEmits, userEmits, state };
});

vi.mock('core/socket', () => ({
    isDeviceConnected: () => mocks.state.deviceConnected,
    userRoomSize: (room: string) => mocks.rooms.get(room) ?? 0,
    getDeviceNamespace: () => ({
        to: (room: string) => ({
            emit: (event: string) => mocks.deviceEmits.push({ room, event }),
            timeout: () => ({
                emitWithAck: async (event: string, payload?: unknown) => {
                    mocks.deviceEmits.push({ room, event, payload });
                    return mocks.state.deviceReplies;
                },
            }),
        }),
    }),
    getIo: () => ({
        to: (room: string) => ({
            emit: (event: string, payload: unknown) => mocks.userEmits.push({ room, event, payload }),
        }),
    }),
}));
vi.mock('util/token.util', () => ({ isCurrentSession: async () => true }));
vi.mock('util/user.util', () => ({
    resolvePermissions: async () =>
        mocks.state.permission ? [{ module: 'ATTENDANCE', status: mocks.state.permission }] : [],
}));
vi.mock('util/logger.util', () => ({ default: { warn: vi.fn(), info: vi.fn() } }));

import { handleLogsDevice, handleLogsWatcher } from 'modules/attendance/devices/devices.logs';

const DEVICE_ID = 'cmdevice00000000000000001';
const WATCH_ROOM = `attendance:device:logs:${DEVICE_ID}`;
const DEVICE_ROOM = `attendance:device:${DEVICE_ID}`;

type Handler = (...args: unknown[]) => unknown;

const fakeSocket = (data: Record<string, unknown> = {}, userId: string | undefined = 'cmuser0000000000000000001') => {
    const handlers = new Map<string, Handler>();
    const emitted: { event: string; payload?: unknown }[] = [];
    const socket = {
        userId,
        connected: true,
        data: { session: {}, ...data },
        on: (event: string, handler: Handler) => handlers.set(event, handler),
        emit: (event: string, payload?: unknown) => emitted.push({ event, payload }),
        join: (room: string) => mocks.rooms.set(room, (mocks.rooms.get(room) ?? 0) + 1),
        leave: (room: string) => mocks.rooms.set(room, Math.max(0, (mocks.rooms.get(room) ?? 0) - 1)),
    };
    const fire = async (event: string, ...args: unknown[]) => handlers.get(event)?.(...args);
    return { socket, fire, emitted };
};

const ask = async (fire: (event: string, ...args: unknown[]) => Promise<unknown>, event: string, payload: unknown) => {
    const ack = vi.fn();
    await fire(event, payload, ack);
    return ack;
};

beforeEach(() => {
    mocks.rooms.clear();
    mocks.deviceEmits.length = 0;
    mocks.userEmits.length = 0;
    Object.assign(mocks.state, { deviceConnected: true, deviceReplies: [true], permission: 'WRITE' });
});

describe('device log watchers', () => {
    it('starts the stream for an attendance writer', async () => {
        const { socket, fire } = fakeSocket();
        handleLogsWatcher(socket as never);
        const ack = await ask(fire, 'attendance:device:logs:watch', { id: DEVICE_ID });
        expect(ack).toHaveBeenCalledWith(true);
        expect(mocks.rooms.get(WATCH_ROOM)).toBe(1);
        expect(mocks.deviceEmits).toContainEqual({ room: DEVICE_ROOM, event: 'logs:start', payload: undefined });
    });

    it('refuses readers and offline devices', async () => {
        mocks.state.permission = 'READ';
        const reader = fakeSocket();
        handleLogsWatcher(reader.socket as never);
        expect(await ask(reader.fire, 'attendance:device:logs:watch', { id: DEVICE_ID })).toHaveBeenCalledWith(false);
        mocks.state.permission = 'WRITE';
        mocks.state.deviceConnected = false;
        const writer = fakeSocket();
        handleLogsWatcher(writer.socket as never);
        expect(await ask(writer.fire, 'attendance:device:logs:watch', { id: DEVICE_ID })).toHaveBeenCalledWith(false);
        expect(mocks.rooms.get(WATCH_ROOM) ?? 0).toBe(0);
    });

    it('gives up and stops the device when it does not answer', async () => {
        mocks.state.deviceReplies = [];
        const { socket, fire } = fakeSocket();
        handleLogsWatcher(socket as never);
        expect(await ask(fire, 'attendance:device:logs:watch', { id: DEVICE_ID })).toHaveBeenCalledWith(false);
        expect(mocks.rooms.get(WATCH_ROOM)).toBe(0);
        expect(mocks.deviceEmits).toContainEqual({ room: DEVICE_ROOM, event: 'logs:stop' });
    });

    it('stops the device only when the last watcher leaves', async () => {
        const first = fakeSocket();
        const second = fakeSocket();
        handleLogsWatcher(first.socket as never);
        handleLogsWatcher(second.socket as never);
        await ask(first.fire, 'attendance:device:logs:watch', { id: DEVICE_ID });
        await ask(second.fire, 'attendance:device:logs:watch', { id: DEVICE_ID });
        mocks.deviceEmits.length = 0;
        await first.fire('attendance:device:logs:unwatch', { id: DEVICE_ID });
        expect(mocks.deviceEmits).toEqual([]);
        second.socket.leave(WATCH_ROOM);
        await second.fire('disconnect');
        expect(mocks.deviceEmits).toEqual([{ room: DEVICE_ROOM, event: 'logs:stop' }]);
    });
});

describe('device log stream', () => {
    const device = () => fakeSocket({ device: { deviceId: DEVICE_ID, room: DEVICE_ROOM } }, undefined);

    it('relays log lines to the watchers', async () => {
        mocks.rooms.set(WATCH_ROOM, 1);
        const { socket, fire } = device();
        handleLogsDevice(socket as never);
        await fire('logs', { lines: ['12-26 10:00:00.000 I/Device( 42): App started'], extra: true });
        expect(mocks.userEmits).toEqual([
            {
                room: WATCH_ROOM,
                event: 'attendance:device:logs',
                payload: { id: DEVICE_ID, lines: ['12-26 10:00:00.000 I/Device( 42): App started'] },
            },
        ]);
    });

    it('drops empty, oversized and malformed batches', async () => {
        mocks.rooms.set(WATCH_ROOM, 1);
        const { socket, fire } = device();
        handleLogsDevice(socket as never);
        await fire('logs', { lines: [] });
        await fire('logs', { lines: ['x'.repeat(4_001)] });
        await fire('logs', { lines: Array(501).fill('line') });
        await fire('logs', 'not lines');
        expect(mocks.userEmits).toEqual([]);
    });

    it('tells the device to stop when nobody watches', async () => {
        const { socket, fire, emitted } = device();
        handleLogsDevice(socket as never);
        await fire('logs', { lines: ['line'] });
        expect(emitted).toEqual([{ event: 'logs:stop', payload: undefined }]);
        expect(mocks.userEmits).toEqual([]);
    });

    it('ends the stream for watchers when the device disconnects', async () => {
        mocks.rooms.set(WATCH_ROOM, 1);
        mocks.state.deviceConnected = false;
        const { socket, fire } = device();
        handleLogsDevice(socket as never);
        await fire('disconnect');
        expect(mocks.userEmits).toEqual([
            { room: WATCH_ROOM, event: 'attendance:device:logs:end', payload: { id: DEVICE_ID } },
        ]);
    });
});
