import { dropCached, dropCachedPattern } from 'util/cacheBuild.util';
import { cacheAsideItems, cacheAsideList } from 'util/list.util';
import { dropCachedItems, readCachedItems, storeCachedItems } from 'util/cacheItems.util';
import {
    DEVICE_ITEM_KEY,
    DEVICE_ORDERS,
    DEVICE_SCREENSAVER_ITEM_KEY,
    DEVICE_SCREENSAVERS_LIST_KEY,
    DEVICES_LIST_KEY,
    DEVICES_SEARCH_KEY,
    DEVICES_SEARCH_PATTERN,
} from './devices.constants';
import {
    findDeviceScreensavers,
    findDevicesByIds,
    findDevicesForList,
    findOrderedDeviceIds,
    findScreensaversByIds,
    type DeviceRow,
    type ScreensaverRow,
} from './devices.model';
import { shapeDevice, shapeScreensaver } from './devices.view';
import type { DeviceListResult, DeviceOrder, ShapedDevice, ShapedScreensaver } from './devices.types';

export const loadDevices = (order: DeviceOrder): Promise<ShapedDevice[]> =>
    cacheAsideItems({
        idsKey: DEVICES_LIST_KEY(order),
        itemKey: DEVICE_ITEM_KEY,
        rebuild: () => findDevicesForList(order),
        fetchMissing: findDevicesByIds,
        shape: shapeDevice,
    });

export const loadDevicePage = async (
    page: number,
    order: DeviceOrder,
    terms?: readonly string[],
): Promise<DeviceListResult> => {
    const { items, pagination } = await cacheAsideList({
        idsKey: terms ? DEVICES_SEARCH_KEY(order, terms) : DEVICES_LIST_KEY(order),
        itemKey: DEVICE_ITEM_KEY,
        page,
        rebuild: async () =>
            terms ? { ids: await findOrderedDeviceIds(order, terms), rows: [] } : findDevicesForList(order),
        fetchMissing: findDevicesByIds,
        shape: shapeDevice,
    });
    return { devices: items, pagination };
};

export const fetchCachedDevice = async (id: string): Promise<ShapedDevice | null> =>
    (await readCachedItems(DEVICE_ITEM_KEY, [id], findDevicesByIds, shapeDevice)).get(id) ?? null;

export const storeDevice = async (row: DeviceRow): Promise<ShapedDevice> => {
    const [[shaped]] = await Promise.all([storeCachedItems(DEVICE_ITEM_KEY, [row], shapeDevice), dropDeviceList()]);
    return shaped!;
};

export const invalidateDeviceSearches = (): Promise<void> => dropCachedPattern(DEVICES_SEARCH_PATTERN);

export const dropDeviceList = (): Promise<void> =>
    dropCached(DEVICE_ORDERS.map(DEVICES_LIST_KEY)).then(invalidateDeviceSearches);

export const dropDevice = async (id: string): Promise<void> => {
    await Promise.all([dropDeviceList(), dropCachedItems(DEVICE_ITEM_KEY, [id])]);
};

export const loadDeviceScreensavers = (deviceId: string): Promise<ShapedScreensaver[]> =>
    cacheAsideItems({
        idsKey: DEVICE_SCREENSAVERS_LIST_KEY(deviceId),
        itemKey: DEVICE_SCREENSAVER_ITEM_KEY,
        rebuild: () => findDeviceScreensavers(deviceId),
        fetchMissing: findScreensaversByIds,
        shape: shapeScreensaver,
    });

export const storeDeviceScreensavers = async (
    deviceId: string,
    rows: readonly ScreensaverRow[],
    removedIds: readonly string[] = [],
): Promise<ShapedScreensaver[]> => {
    const [shaped] = await Promise.all([
        storeCachedItems(DEVICE_SCREENSAVER_ITEM_KEY, rows, shapeScreensaver),
        dropCached([DEVICE_SCREENSAVERS_LIST_KEY(deviceId)]),
        removedIds.length ? dropCachedItems(DEVICE_SCREENSAVER_ITEM_KEY, removedIds) : undefined,
    ]);
    return shaped;
};

export const dropDeviceScreensavers = async (deviceId: string, ids: readonly string[]): Promise<void> => {
    await Promise.all([
        dropCached([DEVICE_SCREENSAVERS_LIST_KEY(deviceId)]),
        ids.length ? dropCachedItems(DEVICE_SCREENSAVER_ITEM_KEY, ids) : undefined,
    ]);
};
