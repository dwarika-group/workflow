import { afterEach, expect, it, vi } from 'vitest';
import type { Request, Response } from 'express';
import { redis } from 'config/cache.config';
import { prisma } from 'config/database.config';
import { createDevice, removeDevice, updateDevice } from 'modules/attendance/devices/devices.controller';
import {
    DEVICES_LIST_KEY,
    DEVICES_REVISION_KEY,
    DEVICE_TIMEZONE_KEY,
} from 'modules/attendance/devices/devices.constants';
import { fetchCachedDeviceBasic } from 'modules/attendance/devices/devices.cache';
import { fetchDevices, fetchDeviceTime } from 'modules/attendance/devices/devices.service';
import { ANALYZE_KEY } from 'modules/performance/analyze/analyze.constants';
import type { ShapedDevice } from 'modules/attendance/devices/devices.types';

const emitToAll = vi.hoisted(() => vi.fn());
vi.mock('core/emitter', async (importOriginal) => ({
    ...(await importOriginal<typeof import('core/emitter')>()),
    emitToAll,
}));

let deviceId: string | undefined;
afterEach(async () => {
    vi.restoreAllMocks();
    if (deviceId) await prisma.attendanceDevice.deleteMany({ where: { id: deviceId } });
    await redis.del(DEVICES_REVISION_KEY);
});

it('refreshes the cached list and timezone before broadcasting every device change', async () => {
    await fetchDevices();
    const revisionsAtBroadcast: Promise<string | null>[] = [];
    emitToAll.mockImplementation(() => revisionsAtBroadcast.push(redis.get(DEVICES_REVISION_KEY)));
    const response = {
        status: () => response,
        json: vi.fn(),
    };
    const res = response as unknown as Response;
    const input = {
        name: 'Test cached device',
        timezone: 'Asia/Kolkata',
        wifi_ssid: 'local',
        wifi_password: 'test-local-password',
        serial_number: 'CACHE-DEVICE-TEST',
        mac_address: '00:00:00:00:00:08',
    };
    await createDevice({ body: input } as Request, res);
    const created = response.json.mock.lastCall![0].data as ShapedDevice;
    deviceId = created.id;
    const params = { device_id: created.id };

    expect(await fetchDevices()).toContainEqual(created);
    expect(await fetchCachedDeviceBasic(created.id)).toMatchObject({ id: created.id, name: input.name });
    const revision = (await redis.get(DEVICES_REVISION_KEY))!;
    const metadata = JSON.parse((await redis.get(DEVICES_LIST_KEY(revision)))!).data;
    const cachedDevice = metadata.find((device: { id: string }) => device.id === created.id);
    expect(cachedDevice).toMatchObject({ name: created.name, timezone: input.timezone });
    expect(cachedDevice).not.toHaveProperty('wifi_password');

    const clock = vi.spyOn(Date, 'now').mockReturnValue(Date.parse('2031-03-01T10:00:00Z'));
    expect(await fetchDeviceTime(created.id)).toMatchObject({ timestamp: '2031-03-01T15:30:00' });
    expect(await redis.get(DEVICE_TIMEZONE_KEY(created.id, revision))).toBe(input.timezone);
    clock.mockReturnValue(Date.parse('2031-03-01T10:00:01Z'));
    expect(await fetchDeviceTime(created.id)).toMatchObject({ timestamp: '2031-03-01T15:30:01' });
    clock.mockRestore();

    const analyzeKey = ANALYZE_KEY(created.id, '2031-03-01', '2031-03-02', 'employee-revision', revision);
    await redis.set(analyzeKey, 'cached report', 'EX', 60);
    const changed = { ...input, name: 'Renamed cached device', timezone: 'UTC', wifi_password: 'test-new-password' };
    await updateDevice({ body: changed, params } as unknown as Request, res);
    expect(await redis.get(analyzeKey)).toBeNull();
    expect(await fetchDevices()).toContainEqual(expect.objectContaining({ id: created.id, ...changed }));
    expect(await fetchCachedDeviceBasic(created.id)).toMatchObject({ name: changed.name });
    const nextRevision = (await redis.get(DEVICES_REVISION_KEY))!;
    expect(nextRevision).not.toBe(revision);
    vi.spyOn(Date, 'now').mockReturnValue(Date.parse('2031-03-01T10:00:02Z'));
    expect(await fetchDeviceTime(created.id)).toMatchObject({ timestamp: '2031-03-01T10:00:02' });
    expect(await redis.get(DEVICE_TIMEZONE_KEY(created.id, nextRevision))).toBe('UTC');

    await removeDevice({ params } as unknown as Request, res);
    await expect(fetchCachedDeviceBasic(created.id)).resolves.toBeNull();
    await expect(fetchDeviceTime(created.id)).rejects.toMatchObject({ code: 404 });
    expect((await fetchDevices()).some(({ id }) => id === created.id)).toBe(false);
    expect(emitToAll.mock.calls).toEqual([
        ['attendance:device:create', { id: created.id }],
        ['attendance:device:modify', { id: created.id }],
        ['attendance:device:remove', { id: created.id }],
    ]);
    await expect(Promise.all(revisionsAtBroadcast)).resolves.toEqual([null, null, null]);
});
