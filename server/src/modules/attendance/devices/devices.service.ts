import { DEVICE_MAX } from 'config/env.config';
import { err } from 'util/errors.util';
import { searchKeywords } from 'util/search.util';
import { EMPTY_PAGE } from 'util/list.util';
import { invalidateAllAttendanceCaches } from 'modules/attendance/records/records.service';
import { SYSTEM_DEVICE_ID } from './devices.constants';
import type { ShapedDevice, DeviceFormBody, DeviceLimitResult, DeviceListResult, DeviceOrder } from './devices.types';
import { countUserDevices, createDeviceRow, deleteDeviceRow, updateDeviceRow } from './devices.model';
import { dropDevice, fetchCachedDevice, loadDeviceSearch, loadDevices, storeDevice } from './devices.cache';
import { consumePairingCode, issuePairingCode, type PairingCode } from './devices.pairing';
import { generateDeviceTokens, revokeDeviceTokens, type DeviceTokens } from './devices.token';
import { disconnectDeviceSockets } from './devices.socket';

export const fetchDeviceOptions = async () =>
    (await loadDevices('ASC')).map(({ id, name, timezone }) => ({ id, name, timezone }));

export const fetchDevices = (order: DeviceOrder = 'ASC'): Promise<ShapedDevice[]> => loadDevices(order);

export const fetchDeviceSearch = async (q: string, page = 1, order: DeviceOrder = 'ASC'): Promise<DeviceListResult> => {
    const terms = searchKeywords(q);
    return terms.length ? loadDeviceSearch(terms, page, order) : { devices: [], pagination: EMPTY_PAGE };
};

export const registerDevice = async (data: DeviceFormBody): Promise<ShapedDevice> =>
    storeDevice(await createDeviceRow(data));

export const modifyDevice = async (id: string, data: DeviceFormBody): Promise<ShapedDevice> => {
    const row = await updateDeviceRow(id, data);
    if (!row) throw err('Device no longer exists.', 404);
    const [device] = await Promise.all([storeDevice(row), invalidateAllAttendanceCaches()]);
    return device;
};

export const deleteDevice = async (id: string): Promise<boolean> => {
    if (id === SYSTEM_DEVICE_ID) throw err('Cannot remove system device.', 409);
    if (!(await deleteDeviceRow(id))) return false;
    await Promise.all([dropDevice(id), invalidateAllAttendanceCaches(), revokeDeviceTokens(id)]);
    await disconnectDeviceSockets(id);
    return true;
};

export const verifyDeviceLimit = async (): Promise<DeviceLimitResult> => ({
    limit_reached: (await countUserDevices()) >= DEVICE_MAX,
});

export const shapePairedDevice = ({ id, name, timezone }: ShapedDevice) => ({ id, name, timezone });

const findPairableDevice = async (id: string): Promise<ShapedDevice> => {
    const device = await fetchCachedDevice(id);
    if (!device) throw err('Device no longer exists.', 404);
    if (id === SYSTEM_DEVICE_ID) throw err('Cannot pair system device.', 409);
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
    if (!device) {
        await revokeDeviceTokens(id);
        throw err('Device no longer exists.', 404);
    }
    return { device, auth };
};
