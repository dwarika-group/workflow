import { afterAll, expect, it, vi } from 'vitest';
import { redis } from 'config/cache.config';
import { prisma } from 'config/database.config';
import { TIMEZONE } from 'config/env.config';
import {
    DEVICE_ITEM_KEY,
    DEVICE_ORDERS,
    DEVICES_LIST_KEY,
    DEVICES_SEARCH_KEY,
    SYSTEM_DEVICE_ID,
} from 'modules/attendance/devices/devices.constants';
import {
    deleteDevice,
    fetchDeviceOptions,
    fetchDevices,
    fetchDeviceSearch,
    modifyDevice,
    registerDevice,
} from 'modules/attendance/devices/devices.service';
import { iList, iSearch } from 'modules/attendance/devices/devices.validation';
import { searchKeywords } from 'util/search.util';
import { zonedDateParts } from 'util/timezone.util';

const emitDeviceEvent = vi.hoisted(() => vi.fn(async () => {}));
vi.mock('modules/attendance/devices/devices.socket', () => ({
    emitDeviceEvent,
    emitDeviceModify: () => {},
    disconnectDeviceSockets: async () => {},
}));

const deviceIds: string[] = [];
afterAll(async () => {
    if (deviceIds.length) {
        await prisma.attendanceDevice.deleteMany({ where: { id: { in: deviceIds } } });
        await redis.del(...deviceIds.map(DEVICE_ITEM_KEY));
    }
    await redis.del(...DEVICE_ORDERS.map(DEVICES_LIST_KEY));
    const keys = await redis.keys('v1:attendance:devices:search:*');
    if (keys.length) await redis.del(...keys);
});

const register = async (name: string, timezone: string) => {
    const device = await registerDevice({ name, timezone, status: 'ENABLED' });
    deviceIds.push(device.id);
    return device;
};

const ids = async (q: string) => (await fetchDeviceSearch(q)).devices.map(({ id }) => id);

it('searches device names, zones, countries and created dates in list order', async () => {
    const gate = await register('Zz search north gate', 'Asia/Kolkata');
    const dock = await register('Zz search loading dock', 'America/New_York');
    const lobby = await register('Zz search lobby', 'UTC');

    expect(await ids('"north gate"')).toEqual([gate.id]);
    expect(await ids('"loading dock"')).toEqual([dock.id]);
    expect(await ids('new_york')).toEqual([dock.id]);
    expect(await ids('"america new york"')).toEqual([dock.id]);
    expect(await ids('india')).toContain(gate.id);
    expect(await ids('india')).not.toContain(dock.id);
    expect(await ids('"united states"')).toContain(dock.id);
    expect(await ids('other')).toContain(lobby.id);

    const today = zonedDateParts(new Date(), TIMEZONE);
    const pad = (value: number) => String(value).padStart(2, '0');
    const date = `${pad(today.day)}/${pad(today.month)}/${today.year}`;
    const iso = `${today.year}-${pad(today.month)}-${pad(today.day)}`;
    for (const query of [date, iso]) {
        expect(await ids(query)).toEqual(expect.arrayContaining([gate.id, dock.id, lobby.id]));
    }
    expect(await ids('01/01/1999')).toEqual([]);

    const either = await ids('"north gate" lobby');
    expect(either.filter((id) => [gate.id, dock.id, lobby.id].includes(id))).toEqual([lobby.id, gate.id]);

    const result = await fetchDeviceSearch('"zz search"');
    expect(result.devices.map(({ id }) => id)).toEqual([dock.id, lobby.id, gate.id]);
    expect(result.devices[0]).toEqual({ ...dock, created_at: dock.created_at.toISOString() });
    expect(result.pagination).toEqual({ current_page: 1, total_pages: 1, has_next: false });
});

it('returns nothing for empty queries and never returns the system device', async () => {
    const empty = { devices: [], pagination: { current_page: 1, total_pages: 1, has_next: false } };
    expect(await fetchDeviceSearch('   ')).toEqual(empty);
    expect(await fetchDeviceSearch('""')).toEqual(empty);

    const system = await prisma.attendanceDevice.findUnique({ where: { id: SYSTEM_DEVICE_ID } });
    expect(system).not.toBeNull();
    expect(await ids(system!.name)).not.toContain(SYSTEM_DEVICE_ID);
    expect(await ids(system!.timezone)).not.toContain(SYSTEM_DEVICE_ID);

    expect(iSearch.schema.safeParse({ q: '' }).success).toBe(false);
    expect(iSearch.schema.safeParse({ q: 'x'.repeat(51) }).success).toBe(false);
    expect(iSearch.schema.safeParse({ q: 'gate', extra: '1' }).success).toBe(false);
    expect(iSearch.schema.parse({ q: 'gate' })).toEqual({ q: 'gate', page: 1, order: 'ASC' });
});

it('caches search ids under v1 keys and drops them on every device write', async () => {
    const query = '"Zz search cache"';
    const key = DEVICES_SEARCH_KEY('ASC', searchKeywords(query));
    expect(key.startsWith('v1:attendance:devices:search:ASC:')).toBe(true);

    expect(await ids(query)).toEqual([]);
    expect(JSON.parse((await redis.get(key))!).data).toEqual([]);

    const device = await register('Zz search cache gate', 'Asia/Kolkata');
    expect(await redis.get(key)).toBeNull();
    expect(await ids(query)).toEqual([device.id]);
    expect(JSON.parse((await redis.get(key))!).data).toEqual([device.id]);

    await modifyDevice(device.id, { name: 'Zz renamed gate', timezone: 'Asia/Kolkata', status: 'ENABLED' });
    expect(await redis.get(key)).toBeNull();
    expect(await ids(query)).toEqual([]);
    expect(await ids('"zz renamed"')).toEqual([device.id]);

    await modifyDevice(device.id, { name: 'Zz search cache gate', timezone: 'Asia/Kolkata', status: 'ENABLED' });
    expect(await ids(query)).toEqual([device.id]);
    expect(await redis.get(key)).not.toBeNull();

    expect(await deleteDevice(device.id)).toBe(true);
    expect(await redis.get(key)).toBeNull();
    expect(await ids(query)).toEqual([]);
});

it('orders the list and search A to Z for ASC and Z to A for DSC under separate keys', async () => {
    const alpha = await register('Zz order alpha', 'Asia/Kolkata');
    const beta = await register('Zz order beta', 'Asia/Kolkata');
    const twin = await register('Zz order beta', 'UTC');
    const ours = [alpha.id, beta.id, twin.id];
    const ascending = [alpha.id, ...[beta.id, twin.id].sort()];
    const descending = [...ascending].reverse();
    const pick = (rows: { id: string }[]) => rows.map(({ id }) => id).filter((id) => ours.includes(id));

    expect(pick((await fetchDevices(1, 'ASC')).devices)).toEqual(ascending);
    expect(pick((await fetchDevices(1, 'DSC')).devices)).toEqual(descending);
    expect(pick((await fetchDevices()).devices)).toEqual(ascending);
    expect((await fetchDevices(1, 'ASC')).pagination).toEqual({ current_page: 1, total_pages: 1, has_next: false });
    expect(pick(await fetchDeviceOptions())).toEqual(ascending);
    const cachedIds = async (key: string) =>
        (JSON.parse((await redis.get(key))!).data as string[]).filter((id) => ours.includes(id));
    expect(await cachedIds(DEVICES_LIST_KEY('ASC'))).toEqual(ascending);
    expect(await cachedIds(DEVICES_LIST_KEY('DSC'))).toEqual(descending);

    const query = '"zz order"';
    expect(pick((await fetchDeviceSearch(query, 1, 'ASC')).devices)).toEqual(ascending);
    expect(pick((await fetchDeviceSearch(query, 1, 'DSC')).devices)).toEqual(descending);
    const terms = searchKeywords(query);
    const [newestKey, oldestKey] = [DEVICES_SEARCH_KEY('ASC', terms), DEVICES_SEARCH_KEY('DSC', terms)];
    expect(newestKey).not.toBe(oldestKey);
    expect(oldestKey.startsWith('v1:attendance:devices:search:DSC:')).toBe(true);
    expect(JSON.parse((await redis.get(newestKey))!).data).toEqual(ascending);
    expect(JSON.parse((await redis.get(oldestKey))!).data).toEqual(descending);

    await modifyDevice(alpha.id, { name: 'Zz order gamma', timezone: 'Asia/Kolkata', status: 'ENABLED' });
    for (const key of [newestKey, oldestKey, ...DEVICE_ORDERS.map(DEVICES_LIST_KEY)]) {
        expect(await redis.get(key)).toBeNull();
    }
    expect(pick((await fetchDeviceSearch(query, 1, 'DSC')).devices)).toEqual([alpha.id, ...descending.slice(0, 2)]);
    expect(pick((await fetchDevices(1, 'ASC')).devices)).toEqual([...ascending.slice(1), alpha.id]);

    expect(iList.schema.parse({})).toEqual({ page: 1, order: 'ASC' });
    expect(iList.schema.parse({ page: '2', order: 'DSC' })).toEqual({ page: 2, order: 'DSC' });
    expect(iList.schema.safeParse({ order: 'NAME' }).success).toBe(false);
    expect(iList.schema.safeParse({ page: '0' }).success).toBe(false);
    expect(iSearch.schema.parse({ q: 'gate', order: 'DSC' })).toEqual({ q: 'gate', page: 1, order: 'DSC' });
});

it('sorts mixed-case names with localeCompare on both the list and the search', async () => {
    const apple = await register('apple zz mixed', 'Asia/Kolkata');
    const zebra = await register('Zebra zz mixed', 'Asia/Kolkata');
    const beta = await register('beta zz mixed', 'UTC');
    const ours = [apple.id, zebra.id, beta.id];
    const ascending = [apple.id, beta.id, zebra.id];
    const pick = (rows: { id: string }[]) => rows.map(({ id }) => id).filter((id) => ours.includes(id));

    expect(pick((await fetchDevices(1, 'ASC')).devices)).toEqual(ascending);
    expect(pick((await fetchDevices(1, 'DSC')).devices)).toEqual([...ascending].reverse());
    expect(pick((await fetchDeviceSearch('"zz mixed"', 1, 'ASC')).devices)).toEqual(ascending);
    expect(pick((await fetchDeviceSearch('"zz mixed"', 1, 'DSC')).devices)).toEqual([...ascending].reverse());
});
