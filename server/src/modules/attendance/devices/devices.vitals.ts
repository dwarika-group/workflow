import type { Socket } from 'socket.io';
import { getDeviceNamespace, getIo, isDeviceConnected, userRoomSize, type DeviceSocketIdentity } from 'core/socket';
import { isCurrentSession } from 'util/token.util';
import { resolvePermissions } from 'util/user.util';
import logger from 'util/logger.util';
import { DEVICE_ROOM, DEVICE_VITALS_ROOM, DEVICE_VITALS_TIMEOUT } from './devices.constants';
import {
    deviceRingerSchema,
    deviceVitalsSchema,
    deviceVitalsTargetSchema,
    deviceVolumeSchema,
} from './devices.validation';

const COMMAND_GAP_MS = 200;

const respondWith = (ack: unknown) => (ok: boolean) => {
    if (typeof ack === 'function') ack(ok);
};

export const canWatch = async (socket: Socket): Promise<boolean> => {
    if (!socket.userId || !(await isCurrentSession(socket.data.session))) return false;
    const permissions = await resolvePermissions(socket.userId);
    return permissions.some((permission) => permission.module === 'ATTENDANCE' && permission.status === 'WRITE');
};

export const askDevice = async (deviceId: string, event: string, payload?: unknown): Promise<boolean> => {
    const target = getDeviceNamespace()?.to(DEVICE_ROOM(deviceId)).timeout(DEVICE_VITALS_TIMEOUT);
    if (!target) return false;
    const replies: unknown[] =
        payload === undefined ? await target.emitWithAck(event) : await target.emitWithAck(event, payload);
    return replies.some((reply) => reply === true);
};

const stopIfUnwatched = (deviceId: string): void => {
    if (userRoomSize(DEVICE_VITALS_ROOM(deviceId)) > 0) return;
    getDeviceNamespace()?.to(DEVICE_ROOM(deviceId)).emit('vitals:stop');
};

export const handleVitalsWatcher = (socket: Socket): void => {
    const watched = new Set<string>();
    let lastCommand = -Infinity;

    const leave = (deviceId: string) => {
        if (!watched.delete(deviceId)) return;
        socket.leave(DEVICE_VITALS_ROOM(deviceId));
        stopIfUnwatched(deviceId);
    };

    socket.on('attendance:device:vitals:watch', async (payload: unknown, ack: unknown) => {
        const respond = respondWith(ack);
        const parsed = deviceVitalsTargetSchema.safeParse(payload);
        if (!parsed.success) return respond(false);
        const { id } = parsed.data;
        try {
            if (!(await canWatch(socket)) || !isDeviceConnected(DEVICE_ROOM(id))) return respond(false);
            watched.add(id);
            socket.join(DEVICE_VITALS_ROOM(id));
            if (!(await askDevice(id, 'vitals:start'))) throw new Error('Device did not answer.');
            respond(socket.connected && watched.has(id));
        } catch (error) {
            logger.warn(`[Devices] Vitals of ${id} unavailable: ${(error as Error).message}`);
            leave(id);
            respond(false);
        }
    });

    socket.on('attendance:device:vitals:unwatch', (payload: unknown) => {
        const parsed = deviceVitalsTargetSchema.safeParse(payload);
        if (parsed.success) leave(parsed.data.id);
    });

    socket.on('attendance:device:vitals:volume', async (payload: unknown, ack: unknown) => {
        const respond = respondWith(ack);
        const parsed = deviceVolumeSchema.safeParse(payload);
        if (!parsed.success || !watched.has(parsed.data.id)) return respond(false);
        const now = Date.now();
        if (now - lastCommand < COMMAND_GAP_MS) return respond(false);
        lastCommand = now;
        try {
            if (!(await canWatch(socket))) return respond(false);
            respond(await askDevice(parsed.data.id, 'vitals:volume', { direction: parsed.data.direction }));
        } catch (error) {
            logger.warn(`[Devices] Volume of ${parsed.data.id} unchanged: ${(error as Error).message}`);
            respond(false);
        }
    });

    socket.on('attendance:device:vitals:ringer', async (payload: unknown, ack: unknown) => {
        const respond = respondWith(ack);
        const parsed = deviceRingerSchema.safeParse(payload);
        if (!parsed.success || !watched.has(parsed.data.id)) return respond(false);
        const now = Date.now();
        if (now - lastCommand < COMMAND_GAP_MS) return respond(false);
        lastCommand = now;
        try {
            if (!(await canWatch(socket))) return respond(false);
            respond(await askDevice(parsed.data.id, 'vitals:ringer', { mode: parsed.data.mode }));
        } catch (error) {
            logger.warn(`[Devices] Sound mode of ${parsed.data.id} unchanged: ${(error as Error).message}`);
            respond(false);
        }
    });

    socket.on('disconnect', () => {
        watched.forEach(stopIfUnwatched);
        watched.clear();
    });
};

export const handleVitalsDevice = (socket: Socket): void => {
    const { deviceId, room } = socket.data.device as DeviceSocketIdentity;
    const watchers = DEVICE_VITALS_ROOM(deviceId);

    socket.on('vitals', (payload: unknown) => {
        if (userRoomSize(watchers) === 0) {
            socket.emit('vitals:stop');
            return;
        }
        const parsed = deviceVitalsSchema.safeParse(payload);
        if (!parsed.success) {
            logger.warn(`[Devices] Vitals of ${deviceId} rejected: ${parsed.error.issues[0]?.path.join('.')}`);
            return;
        }
        getIo()
            ?.to(watchers)
            .emit('attendance:device:vitals', { id: deviceId, vitals: { ...parsed.data, received_at: Date.now() } });
    });

    socket.on('disconnect', () => {
        if (isDeviceConnected(room) || userRoomSize(watchers) === 0) return;
        getIo()?.to(watchers).emit('attendance:device:vitals:end', { id: deviceId });
    });
};
