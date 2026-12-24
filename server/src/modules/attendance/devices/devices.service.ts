import { DEVICE_MAX } from 'config/env.config';
import { err } from 'util/errors.util';
import { searchKeywords } from 'util/search.util';
import { EMPTY_PAGE } from 'util/list.util';
import { invalidateAllAttendanceCaches } from 'modules/attendance/records/records.service';
import { SYSTEM_DEVICE_ID } from './devices.constants';
import type { ShapedDevice, DeviceFormBody, DeviceListResult, DeviceOrder } from './devices.types';
import { SCREENSAVER_MESSAGES } from 'util/deviceScreensavers';
import {
    countUserDevices,
    createDeviceRow,
    createDeviceScreensaverRow,
    deleteDeviceRow,
    deleteDeviceScreensaverRow,
    updateDeviceRow,
    updateDeviceScreensaverRow,
    findDeviceScreensavers,
    type ScreensaverRow,
    type ScreensaverWrite,
} from './devices.model';
import { shapeScreensaver } from './devices.view';
import {
    checkDeviceScreensaverFile,
    claimDeviceScreensaverUpload,
    queueDeviceFolderDeletion,
    queueDeviceScreensaverDeletions,
    saveDeviceScreensaverFile,
} from './devices.storage';
import {
    emitDeviceScreensaverChanges,
    emitWebScreensaverChanges,
    type DeviceScreensaver,
} from './devices.screensavers';
import {
    dropDevice,
    dropDeviceScreensavers,
    fetchCachedDevice,
    loadDeviceScreensavers,
    loadDevicePage,
    loadDevices,
    storeDevice,
    storeDeviceScreensavers,
} from './devices.cache';
import { consumePairingCode, issuePairingCode, type PairingCode } from './devices.pairing';
import { generateDeviceTokens, revokeDeviceTokens, type DeviceTokens } from './devices.token';
import { disconnectDeviceSockets } from './devices.socket';

export const fetchDeviceOptions = async () =>
    (await loadDevices('ASC')).map(({ id, name, timezone, status }) => ({ id, name, timezone, status }));

export const fetchDevices = (page = 1, order: DeviceOrder = 'ASC'): Promise<DeviceListResult> =>
    loadDevicePage(page, order);

export const fetchDeviceSearch = async (q: string, page = 1, order: DeviceOrder = 'ASC'): Promise<DeviceListResult> => {
    const terms = searchKeywords(q);
    return terms.length ? loadDevicePage(page, order, terms) : { devices: [], pagination: EMPTY_PAGE };
};

export const registerDevice = async (data: DeviceFormBody): Promise<ShapedDevice> =>
    storeDevice(await createDeviceRow(data));

export const modifyDevice = async (id: string, data: DeviceFormBody): Promise<ShapedDevice> => {
    if (id === SYSTEM_DEVICE_ID && data.status === 'DISABLED') throw err('Cannot disable system device.', 409);
    const row = await updateDeviceRow(id, data);
    if (!row) throw err('Device no longer exists.', 404);
    const [device] = await Promise.all([storeDevice(row), invalidateAllAttendanceCaches()]);
    if (device.status === 'DISABLED') {
        await revokeDeviceTokens(id);
        await disconnectDeviceSockets(id);
    }
    return device;
};

const SCREENSAVER_WRITE_ERRORS = {
    gone: ['Device no longer exists.', 404],
    missing: ['Screensaver no longer exists.', 404],
    full: [SCREENSAVER_MESSAGES.limit, 409],
} as const;

const publishScreensaverChanges = async (
    deviceId: string,
    before: readonly ScreensaverRow[],
    after: readonly ScreensaverRow[],
    removedIds: readonly string[] = [],
): Promise<DeviceScreensaver[]> => {
    const shaped = await storeDeviceScreensavers(deviceId, after, removedIds);
    const previous = before.map(shapeScreensaver);
    emitDeviceScreensaverChanges(deviceId, previous, shaped);
    await emitWebScreensaverChanges(deviceId, previous, shaped);
    return shaped;
};

const settleScreensaverWrite = async (
    deviceId: string,
    saved: ScreensaverWrite,
    upload: string | null,
): Promise<DeviceScreensaver> => {
    if (saved.status !== 'saved') {
        if (upload) await queueDeviceScreensaverDeletions(deviceId, [upload]);
        const [message, code] = SCREENSAVER_WRITE_ERRORS[saved.status];
        throw err(message, code);
    }
    if (upload) await claimDeviceScreensaverUpload(deviceId, upload);
    const shaped = await publishScreensaverChanges(deviceId, saved.before, saved.after);
    return shaped.find(({ id }) => id === saved.id)!;
};

export const createDeviceScreensaver = async (
    deviceId: string,
    name: string,
    file: Express.Multer.File | undefined,
): Promise<DeviceScreensaver> => {
    if (!file) throw err(SCREENSAVER_MESSAGES.missingFile, 422);
    checkDeviceScreensaverFile(file);
    const data = await saveDeviceScreensaverFile(file, deviceId);
    return settleScreensaverWrite(deviceId, await createDeviceScreensaverRow(deviceId, name, data), data);
};

export const modifyDeviceScreensaver = async (
    deviceId: string,
    filename: string,
    name: string,
): Promise<DeviceScreensaver> =>
    settleScreensaverWrite(deviceId, await updateDeviceScreensaverRow(deviceId, filename, name), null);

export const removeDeviceScreensaver = async (deviceId: string, filename: string): Promise<boolean> => {
    const removed = await deleteDeviceScreensaverRow(deviceId, filename);
    if (!removed) return false;
    await Promise.all([
        queueDeviceScreensaverDeletions(deviceId, [filename]),
        publishScreensaverChanges(deviceId, removed.before, removed.after, [removed.id]),
    ]);
    return true;
};

export const listDeviceScreensavers = async (deviceId: string): Promise<{ screensavers: DeviceScreensaver[] }> => {
    if (!(await fetchCachedDevice(deviceId))) throw err('Device no longer exists.', 404);
    return { screensavers: await loadDeviceScreensavers(deviceId) };
};

export const hasDeviceScreensaverFile = async (deviceId: string, filename: string): Promise<boolean> =>
    (await loadDeviceScreensavers(deviceId)).some(({ data }) => data === filename);

export const deleteDevice = async (id: string): Promise<boolean> => {
    if (id === SYSTEM_DEVICE_ID) throw err('Cannot remove system device.', 409);
    const screensaverIds = (await findDeviceScreensavers(id)).map((row) => row.id);
    if (!(await deleteDeviceRow(id))) return false;
    await Promise.all([
        dropDevice(id),
        dropDeviceScreensavers(id, screensaverIds),
        invalidateAllAttendanceCaches(),
        revokeDeviceTokens(id),
        queueDeviceFolderDeletion(id),
    ]);
    await disconnectDeviceSockets(id);
    return true;
};

export const shapePairedDevice = ({ id, name, timezone }: ShapedDevice) => ({ id, name, timezone });

const findPairableDevice = async (id: string): Promise<ShapedDevice> => {
    const device = await fetchCachedDevice(id);
    if (!device) throw err('Device no longer exists.', 404);
    if (id === SYSTEM_DEVICE_ID) throw err('Cannot pair system device.', 409);
    if (device.status === 'DISABLED') throw err('Device is disabled.', 409);
    return device;
};

export const createPairingCode = async (id: string): Promise<PairingCode> => {
    await findPairableDevice(id);
    return issuePairingCode(id);
};

export const pairDevice = async (id: string, code: string): Promise<{ device: ShapedDevice; auth: DeviceTokens }> => {
    await findPairableDevice(id);
    await consumePairingCode(id, code);
    const { pairingId, auth } = await generateDeviceTokens(id);
    await disconnectDeviceSockets(id, pairingId);
    const device = await fetchCachedDevice(id);
    if (!device || device.status === 'DISABLED') {
        await revokeDeviceTokens(id);
        await disconnectDeviceSockets(id);
        throw device ? err('Device is disabled.', 409) : err('Device no longer exists.', 404);
    }
    return { device, auth };
};
