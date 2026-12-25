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

import { handleVitalsDevice, handleVitalsWatcher } from 'modules/attendance/devices/devices.vitals';

const DEVICE_ID = 'cmdevice00000000000000001';
const WATCH_ROOM = `attendance:device:vitals:${DEVICE_ID}`;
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

const vitals = {
    battery_percent: 80,
    battery_charging: true,
    battery_source: 'AC',
    widget: 'CAMERA',
    faces: ['cmemployee000000000000001'],
    device_time: 1_766_640_000_000,
    timezone: 'Asia/Kolkata',
    network_type: 'WIFI',
    location_status: 'LOCKED',
    queued_punches: 2,
    uptime: 60_000,
    model: 'Google sdk',
    android_version: '12',
};

beforeEach(() => {
    mocks.rooms.clear();
    mocks.deviceEmits.length = 0;
    mocks.userEmits.length = 0;
    Object.assign(mocks.state, { deviceConnected: true, deviceReplies: [true], permission: 'WRITE' });
});

describe('device vitals watchers', () => {
    it('starts the stream for an attendance writer', async () => {
        const { socket, fire } = fakeSocket();
        handleVitalsWatcher(socket as never);
        const ack = await ask(fire, 'attendance:device:vitals:watch', { id: DEVICE_ID });
        expect(ack).toHaveBeenCalledWith(true);
        expect(mocks.rooms.get(WATCH_ROOM)).toBe(1);
        expect(mocks.deviceEmits).toEqual([{ room: DEVICE_ROOM, event: 'vitals:start', payload: undefined }]);
    });

    it.each([
        ['read-only access', () => (mocks.state.permission = 'READ')],
        ['no attendance access', () => (mocks.state.permission = null)],
        ['an offline device', () => (mocks.state.deviceConnected = false)],
    ])('refuses %s', async (_name, arrange) => {
        arrange();
        const { socket, fire } = fakeSocket();
        handleVitalsWatcher(socket as never);
        const ack = await ask(fire, 'attendance:device:vitals:watch', { id: DEVICE_ID });
        expect(ack).toHaveBeenCalledWith(false);
        expect(mocks.rooms.get(WATCH_ROOM) ?? 0).toBe(0);
        expect(mocks.deviceEmits).toEqual([]);
    });

    it('gives up and stops the device when it does not answer', async () => {
        mocks.state.deviceReplies = [];
        const { socket, fire } = fakeSocket();
        handleVitalsWatcher(socket as never);
        const ack = await ask(fire, 'attendance:device:vitals:watch', { id: DEVICE_ID });
        expect(ack).toHaveBeenCalledWith(false);
        expect(mocks.rooms.get(WATCH_ROOM)).toBe(0);
        expect(mocks.deviceEmits.map(({ event }) => event)).toEqual(['vitals:start', 'vitals:stop']);
    });

    it('rejects a bad device id', async () => {
        const { socket, fire } = fakeSocket();
        handleVitalsWatcher(socket as never);
        const ack = await ask(fire, 'attendance:device:vitals:watch', { id: '../x' });
        expect(ack).toHaveBeenCalledWith(false);
    });

    it('stops the device only when the last watcher leaves', async () => {
        const first = fakeSocket();
        const second = fakeSocket();
        handleVitalsWatcher(first.socket as never);
        handleVitalsWatcher(second.socket as never);
        await ask(first.fire, 'attendance:device:vitals:watch', { id: DEVICE_ID });
        await ask(second.fire, 'attendance:device:vitals:watch', { id: DEVICE_ID });
        mocks.deviceEmits.length = 0;
        await first.fire('attendance:device:vitals:unwatch', { id: DEVICE_ID });
        expect(mocks.deviceEmits).toEqual([]);
        second.socket.leave(WATCH_ROOM);
        await second.fire('disconnect');
        expect(mocks.deviceEmits).toEqual([{ room: DEVICE_ROOM, event: 'vitals:stop' }]);
    });

    it('changes the volume only while watching', async () => {
        const { socket, fire } = fakeSocket();
        handleVitalsWatcher(socket as never);
        const early = await ask(fire, 'attendance:device:vitals:volume', { id: DEVICE_ID, direction: 'UP' });
        expect(early).toHaveBeenCalledWith(false);
        await ask(fire, 'attendance:device:vitals:watch', { id: DEVICE_ID });
        const ack = await ask(fire, 'attendance:device:vitals:volume', { id: DEVICE_ID, direction: 'UP' });
        expect(ack).toHaveBeenCalledWith(true);
        expect(mocks.deviceEmits.at(-1)).toEqual({
            room: DEVICE_ROOM,
            event: 'vitals:volume',
            payload: { direction: 'UP' },
        });
        const bad = await ask(fire, 'attendance:device:vitals:volume', { id: DEVICE_ID, direction: 'LOUD' });
        expect(bad).toHaveBeenCalledWith(false);
    });

    it('changes the sound mode only while watching', async () => {
        vi.useFakeTimers();
        try {
            const { socket, fire } = fakeSocket();
            handleVitalsWatcher(socket as never);
            const early = await ask(fire, 'attendance:device:vitals:ringer', { id: DEVICE_ID, mode: 'RING' });
            expect(early).toHaveBeenCalledWith(false);
            await ask(fire, 'attendance:device:vitals:watch', { id: DEVICE_ID });
            const ack = await ask(fire, 'attendance:device:vitals:ringer', { id: DEVICE_ID, mode: 'VIBRATE' });
            expect(ack).toHaveBeenCalledWith(true);
            expect(mocks.deviceEmits.at(-1)).toEqual({
                room: DEVICE_ROOM,
                event: 'vitals:ringer',
                payload: { mode: 'VIBRATE' },
            });
            vi.advanceTimersByTime(1_000);
            mocks.state.deviceReplies = [false];
            const refused = await ask(fire, 'attendance:device:vitals:ringer', { id: DEVICE_ID, mode: 'SILENT' });
            expect(refused).toHaveBeenCalledWith(false);
            vi.advanceTimersByTime(1_000);
            const bad = await ask(fire, 'attendance:device:vitals:ringer', { id: DEVICE_ID, mode: 'LOUD' });
            expect(bad).toHaveBeenCalledWith(false);
        } finally {
            vi.useRealTimers();
        }
    });
});

describe('device vitals stream', () => {
    const device = () =>
        fakeSocket({ device: { deviceId: DEVICE_ID, pairingId: 'p', room: DEVICE_ROOM, device: {} } }, undefined);

    it('relays valid vitals to the watchers without unknown keys', async () => {
        mocks.rooms.set(WATCH_ROOM, 1);
        const { socket, fire } = device();
        handleVitalsDevice(socket as never);
        await fire('vitals', { ...vitals, token: 'secret' });
        expect(mocks.userEmits).toHaveLength(1);
        const [{ room, event, payload }] = mocks.userEmits as [{ room: string; event: string; payload: any }];
        expect(room).toBe(WATCH_ROOM);
        expect(event).toBe('attendance:device:vitals');
        expect(payload.id).toBe(DEVICE_ID);
        expect(payload.vitals).toEqual({ ...vitals, received_at: expect.any(Number) });
    });

    it('drops invalid vitals', async () => {
        mocks.rooms.set(WATCH_ROOM, 1);
        const { socket, fire } = device();
        handleVitalsDevice(socket as never);
        await fire('vitals', { ...vitals, battery_percent: 140 });
        expect(mocks.userEmits).toEqual([]);
    });

    it('tells the device to stop when nobody watches', async () => {
        const { socket, fire, emitted } = device();
        handleVitalsDevice(socket as never);
        await fire('vitals', vitals);
        expect(emitted).toEqual([{ event: 'vitals:stop', payload: undefined }]);
        expect(mocks.userEmits).toEqual([]);
    });

    it('ends the stream for watchers when the device disconnects', async () => {
        mocks.rooms.set(WATCH_ROOM, 1);
        mocks.state.deviceConnected = false;
        const { socket, fire } = device();
        handleVitalsDevice(socket as never);
        await fire('disconnect');
        expect(mocks.userEmits).toEqual([
            { room: WATCH_ROOM, event: 'attendance:device:vitals:end', payload: { id: DEVICE_ID } },
        ]);
    });
});
