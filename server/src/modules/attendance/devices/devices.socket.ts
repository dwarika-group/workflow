import { prisma } from 'config/database.config';
import { singleFlight } from 'config/cache.config';
import { emitToUsers } from 'core/emitter';
import { DEVICE_MODIFY_EVENT, getDeviceNamespace, getIo, type DeviceSocketIdentity } from 'core/socket';
import logger from 'util/logger.util';
import type { PresenceActivity } from 'util/activity.util';
import { DEVICE_ROOM } from './devices.constants';
import { authenticateDevice } from './devices.auth.middleware';
import { verifyDeviceAccess } from './devices.token';
import type { ShapedDevice, ShapedScreensaver } from './devices.types';

type DeviceEvents = {
    'attendance:device:create': { device: ShapedDevice };
    'attendance:device:modify': { device: ShapedDevice };
    'attendance:device:remove': { id: string };
    'attendance:device:activity': { devices: { id: string; activity: PresenceActivity }[] };
    'attendance:device:screensavers:create': { device_id: string; screensaver: ShapedScreensaver };
    'attendance:device:screensavers:modify': { device_id: string; screensaver: ShapedScreensaver };
    'attendance:device:screensavers:remove': { device_id: string; id: string };
};

export async function emitDeviceEvent<Event extends keyof DeviceEvents>(
    event: Event,
    payload: DeviceEvents[Event],
): Promise<void> {
    const rooms = getIo()?.sockets.adapter.rooms;
    if (!rooms) return;
    const connected = [...rooms.keys()].flatMap((room) => (room.startsWith('user:') ? [room.slice(5)] : []));
    if (!connected.length) return;

    try {
        const recipients = await singleFlight('attendance:devices:socket-audience', () =>
            prisma.employeePermission.findMany({
                where: {
                    name: { in: ['ATTENDANCE', 'PERFORMANCE'] },
                    employee_id: { in: connected },
                    employee: { deleted_at: null },
                },
                select: { employee_id: true },
            }),
        );
        emitToUsers([...new Set(recipients.map(({ employee_id }) => employee_id))], event, payload);
    } catch (error) {
        logger.warn(`[Devices] Could not emit ${event}: ${(error as Error).message}`);
    }
}

export const emitDeviceModify = (device: ShapedDevice): void => {
    try {
        getDeviceNamespace()?.to(DEVICE_ROOM(device.id)).emit(DEVICE_MODIFY_EVENT, { device });
    } catch (error) {
        logger.warn(`[Devices] Could not emit ${DEVICE_MODIFY_EVENT}: ${(error as Error).message}`);
    }
};

export async function disconnectDeviceSockets(deviceId: string, keepPairingId?: string): Promise<void> {
    const namespace = getDeviceNamespace();
    if (!namespace) return;
    const sockets = await namespace.in(DEVICE_ROOM(deviceId)).fetchSockets();
    sockets
        .filter(
            (socket) =>
                !keepPairingId || (socket.data.device as DeviceSocketIdentity | undefined)?.pairingId !== keepPairingId,
        )
        .forEach((socket) => socket.disconnect(true));
}

export const verifyDeviceSocket = async (token: string | null, deviceId: string): Promise<DeviceSocketIdentity> => {
    const { device, token: decoded } = await authenticateDevice(token, deviceId, verifyDeviceAccess);
    return { deviceId, pairingId: decoded.sid, room: DEVICE_ROOM(deviceId), device };
};
