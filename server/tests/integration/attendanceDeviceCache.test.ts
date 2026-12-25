import { afterEach, expect, it, vi } from 'vitest';
import type { Request, Response } from 'express';
import { redis } from 'config/cache.config';
import { prisma } from 'config/database.config';
import { createDevice, removeDevice, updateDevice } from 'modules/attendance/devices/devices.controller';
import {
    DEVICE_ITEM_KEY,
    DEVICE_ORDERS,
    DEVICES_LIST_KEY,
    SYSTEM_DEVICE_ID,
} from 'modules/attendance/devices/devices.constants';
import { DEVICE_MAX } from 'config/env.config';
import { fetchCachedDevice } from 'modules/attendance/devices/devices.cache';
import { deleteDevice, fetchDevices, modifyDevice, registerDevice } from 'modules/attendance/devices/devices.service';
import { ANALYZE_ITEM_KEY } from 'modules/performance/analyze/analyze.constants';
import type { ShapedDevice } from 'modules/attendance/devices/devices.types';
import { createEmployee, createScope } from '../fixtures';

const emitDeviceEvent = vi.hoisted(() => vi.fn(async () => {}));
vi.mock('modules/attendance/devices/devices.socket', () => ({
    emitDeviceEvent,
    emitDeviceModify: () => {},
    disconnectDeviceSockets: async () => {},
}));

const deviceIds: string[] = [];
afterEach(async () => {
    vi.clearAllMocks();
    if (deviceIds.length) {
        await prisma.attendance.deleteMany({ where: { device_id: { in: deviceIds } } });
        await prisma.attendanceDevice.deleteMany({ where: { id: { in: deviceIds } } });
        await redis.del(...deviceIds.map(DEVICE_ITEM_KEY));
        deviceIds.length = 0;
    }
    await redis.del(...DEVICE_ORDERS.map(DEVICES_LIST_KEY));
});

const response = () => {
    const res = { status: vi.fn(), json: vi.fn(), end: vi.fn() };
    res.status.mockReturnValue(res);
    return res;
};

it('keeps the v1 list and item keys in step with every device change', async () => {
    await Promise.all(DEVICE_ORDERS.map((order) => fetchDevices(1, order)));
    for (const order of DEVICE_ORDERS) expect(await redis.get(DEVICES_LIST_KEY(order))).not.toBeNull();

    const created = response();
    const input = { name: 'Test cached device', timezone: 'Asia/Kolkata', status: 'ENABLED' };
    await createDevice({ body: input } as Request, created as unknown as Response);
    expect(created.status).toHaveBeenCalledWith(201);
    const device = created.json.mock.lastCall![0].data as ShapedDevice;
    deviceIds.push(device.id);
    const params = { device_id: device.id };

    for (const order of DEVICE_ORDERS) expect(await redis.get(DEVICES_LIST_KEY(order))).toBeNull();
    expect((await fetchDevices()).devices).toContainEqual(JSON.parse(JSON.stringify(device)));
    expect(JSON.parse((await redis.get(DEVICES_LIST_KEY('ASC')))!).data).toContain(device.id);
    expect(await fetchCachedDevice(device.id)).toMatchObject(input);

    const analyzeKey = ANALYZE_ITEM_KEY(device.id, '2031-03-01', '2031-03-02');
    await redis.set(analyzeKey, 'cached report', 'EX', 60);
    const changed = { name: 'Renamed cached device', timezone: 'UTC' };
    await updateDevice({ body: changed, params } as unknown as Request, response() as unknown as Response);
    expect(await redis.get(analyzeKey)).toBeNull();
    expect(await fetchCachedDevice(device.id)).toMatchObject(changed);
    expect((await fetchDevices()).devices).toContainEqual(expect.objectContaining({ id: device.id, ...changed }));

    const removed = response();
    await removeDevice({ params } as unknown as Request, removed as unknown as Response);
    expect(removed.status).toHaveBeenCalledWith(204);
    await expect(fetchCachedDevice(device.id)).resolves.toBeNull();
    expect((await fetchDevices()).devices.some(({ id }) => id === device.id)).toBe(false);

    const repeated = response();
    await removeDevice({ params } as unknown as Request, repeated as unknown as Response);
    expect(repeated.status).toHaveBeenCalledWith(204);

    expect(emitDeviceEvent.mock.calls).toEqual([
        ['attendance:device:create', { device }],
        ['attendance:device:modify', { device: expect.objectContaining({ id: device.id, ...changed }) }],
        ['attendance:device:remove', { id: device.id }],
    ]);
});

it('answers missing, system and recorded devices with their own statuses', async () => {
    await expect(
        modifyDevice('cmissingdevice00000000000', { name: 'Gone', timezone: 'UTC', status: 'ENABLED' }),
    ).rejects.toMatchObject({
        code: 404,
        message: 'Device no longer exists.',
    });
    await expect(deleteDevice('cmissingdevice00000000000')).resolves.toBe(false);
    await expect(deleteDevice(SYSTEM_DEVICE_ID)).rejects.toMatchObject({ code: 409 });

    const device = await registerDevice({ name: 'Test recorded device', timezone: 'Asia/Kolkata', status: 'ENABLED' });
    deviceIds.push(device.id);
    const scope = createScope();
    let employeeId: string | undefined;
    try {
        const employee = await createEmployee(scope, 'device records');
        employeeId = employee.id;
        await prisma.attendance.create({
            data: { employee_id: employee.id, device_id: device.id, status: 'IN', checked_at: new Date() },
        });
        await expect(deleteDevice(device.id)).rejects.toMatchObject({
            code: 409,
            message: 'Device has attendance records.',
        });
        expect(await prisma.attendanceDevice.findUnique({ where: { id: device.id } })).not.toBeNull();
    } finally {
        await prisma.attendance.deleteMany({
            where: { OR: [{ device_id: device.id }, ...(employeeId ? [{ employee_id: employeeId }] : [])] },
        });
        await scope.cleanup();
    }
});

it('never lets parallel creates pass the device limit', async () => {
    const existing = await prisma.attendanceDevice.count({ where: { id: { not: SYSTEM_DEVICE_ID } } });
    const room = DEVICE_MAX - existing;
    const results = await Promise.allSettled(
        Array.from({ length: room + 3 }, (_, index) =>
            registerDevice({ name: `Test limit device ${index}`, timezone: 'UTC', status: 'ENABLED' }),
        ),
    );
    results.forEach((result) => {
        if (result.status === 'fulfilled') deviceIds.push(result.value.id);
    });
    expect(results.filter(({ status }) => status === 'fulfilled')).toHaveLength(room);
    const rejected = results.filter((result): result is PromiseRejectedResult => result.status === 'rejected');
    expect(rejected).toHaveLength(3);
    rejected.forEach(({ reason }) => expect(reason).toMatchObject({ code: 409, message: 'Device limit reached.' }));
});
