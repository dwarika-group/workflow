import type { Socket } from 'socket.io';
import { getDeviceNamespace, getIo, isDeviceConnected, userRoomSize, type DeviceSocketIdentity } from 'core/socket';
import logger from 'util/logger.util';
import { DEVICE_LOGS_ROOM, DEVICE_ROOM } from './devices.constants';
import { deviceLogsSchema, deviceVitalsTargetSchema } from './devices.validation';
import { askDevice, canWatch } from './devices.vitals';

const respondWith = (ack: unknown) => (ok: boolean) => {
    if (typeof ack === 'function') ack(ok);
};

const stopIfUnwatched = (deviceId: string): void => {
    if (userRoomSize(DEVICE_LOGS_ROOM(deviceId)) > 0) return;
    getDeviceNamespace()?.to(DEVICE_ROOM(deviceId)).emit('logs:stop');
};

export const handleLogsWatcher = (socket: Socket): void => {
    const watched = new Set<string>();

    const leave = (deviceId: string) => {
        if (!watched.delete(deviceId)) return;
        socket.leave(DEVICE_LOGS_ROOM(deviceId));
        stopIfUnwatched(deviceId);
    };

    socket.on('attendance:device:logs:watch', async (payload: unknown, ack: unknown) => {
        const respond = respondWith(ack);
        const parsed = deviceVitalsTargetSchema.safeParse(payload);
        if (!parsed.success) return respond(false);
        const { id } = parsed.data;
        try {
            if (!(await canWatch(socket)) || !isDeviceConnected(DEVICE_ROOM(id))) return respond(false);
            watched.add(id);
            socket.join(DEVICE_LOGS_ROOM(id));
            if (!(await askDevice(id, 'logs:start'))) throw new Error('Device did not answer.');
            respond(socket.connected && watched.has(id));
        } catch (error) {
            logger.warn(`[Devices] Logs of ${id} unavailable: ${(error as Error).message}`);
            leave(id);
            respond(false);
        }
    });

    socket.on('attendance:device:logs:unwatch', (payload: unknown) => {
        const parsed = deviceVitalsTargetSchema.safeParse(payload);
        if (parsed.success) leave(parsed.data.id);
    });

    socket.on('disconnect', () => {
        watched.forEach(stopIfUnwatched);
        watched.clear();
    });
};

export const handleLogsDevice = (socket: Socket): void => {
    const { deviceId, room } = socket.data.device as DeviceSocketIdentity;
    const watchers = DEVICE_LOGS_ROOM(deviceId);

    socket.on('logs', (payload: unknown) => {
        if (userRoomSize(watchers) === 0) {
            socket.emit('logs:stop');
            return;
        }
        const parsed = deviceLogsSchema.safeParse(payload);
        if (!parsed.success) {
            logger.warn(`[Devices] Logs of ${deviceId} rejected: ${parsed.error.issues[0]?.path.join('.')}`);
            return;
        }
        getIo()?.to(watchers).emit('attendance:device:logs', { id: deviceId, lines: parsed.data.lines });
    });

    socket.on('disconnect', () => {
        if (isDeviceConnected(room) || userRoomSize(watchers) === 0) return;
        getIo()?.to(watchers).emit('attendance:device:logs:end', { id: deviceId });
    });
};
