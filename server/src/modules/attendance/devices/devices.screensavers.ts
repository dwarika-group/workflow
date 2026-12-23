import { getDeviceNamespace } from 'core/socket';
import logger from 'util/logger.util';
import { DEVICE_ROOM } from './devices.constants';
import type { ShapedScreensaver } from './devices.types';
import { emitDeviceEvent } from './devices.socket';

export type DeviceScreensaver = ShapedScreensaver;

export const emitDeviceScreensaverChanges = (
    deviceId: string,
    before: readonly DeviceScreensaver[],
    after: readonly DeviceScreensaver[],
): void => {
    const namespace = getDeviceNamespace();
    if (!namespace?.adapter.rooms.has(DEVICE_ROOM(deviceId))) return;
    try {
        const room = namespace.to(DEVICE_ROOM(deviceId));
        const previous = new Map(before.map((screensaver) => [screensaver.id, screensaver]));
        const remaining = new Set(after.map(({ id }) => id));
        after.forEach((screensaver) => {
            const old = previous.get(screensaver.id);
            if (!old) room.emit('screensavers:create', { screensaver });
            else if (old.name !== screensaver.name || old.data !== screensaver.data)
                room.emit('screensavers:modify', { screensaver });
        });
        before.forEach(({ id }) => {
            if (!remaining.has(id)) room.emit('screensavers:remove', { id });
        });
    } catch (error) {
        logger.warn(`[Devices] Could not emit screensaver changes: ${(error as Error).message}`);
    }
};

export const emitWebScreensaverChanges = async (
    deviceId: string,
    before: readonly DeviceScreensaver[],
    after: readonly DeviceScreensaver[],
): Promise<void> => {
    const previous = new Map(before.map((screensaver) => [screensaver.id, screensaver]));
    const remaining = new Set(after.map(({ id }) => id));
    for (const screensaver of after) {
        const old = previous.get(screensaver.id);
        if (!old) await emitDeviceEvent('attendance:device:screensavers:create', { device_id: deviceId, screensaver });
        else if (old.name !== screensaver.name || old.data !== screensaver.data)
            await emitDeviceEvent('attendance:device:screensavers:modify', { device_id: deviceId, screensaver });
    }
    for (const { id } of before) {
        if (!remaining.has(id))
            await emitDeviceEvent('attendance:device:screensavers:remove', { device_id: deviceId, id });
    }
};
