import type { Prisma } from '@prisma/client';
import { prisma } from 'config/database.config';
import { SYSTEM_DEVICE_ID } from './devices.constants';

const DEVICE_METADATA_SELECT = {
    id: true,
    name: true,
    timezone: true,
    serial_number: true,
    mac_address: true,
    created_at: true,
};

const DEVICE_WIFI_SELECT = { id: true, wifi_ssid: true, wifi_password: true };
const DEVICE_SELECT = { ...DEVICE_METADATA_SELECT, ...DEVICE_WIFI_SELECT };

export const DEVICE_LIMIT = 100;

export type DeviceRow = Prisma.AttendanceDeviceGetPayload<{ select: typeof DEVICE_SELECT }>;

export type DeviceMetadata = Prisma.AttendanceDeviceGetPayload<{ select: typeof DEVICE_METADATA_SELECT }>;

export const findDeviceMetadata = (): Promise<DeviceMetadata[]> =>
    prisma.attendanceDevice.findMany({
        select: DEVICE_METADATA_SELECT,
        orderBy: { name: 'asc' },
        take: DEVICE_LIMIT,
    });

export const findDeviceWifi = (ids: string[]) =>
    prisma.attendanceDevice.findMany({ where: { id: { in: ids } }, select: DEVICE_WIFI_SELECT });

export const countDevices = (): Promise<number> =>
    prisma.attendanceDevice.count({ where: { id: { not: SYSTEM_DEVICE_ID } } });

export const findDeviceByMacOrSerial = (mac_address: string, serial_number: string) =>
    prisma.attendanceDevice.findFirst({
        where: { OR: [{ mac_address }, { serial_number }] },
        select: { id: true },
    });

export const createDeviceRow = (data: Prisma.AttendanceDeviceUncheckedCreateInput): Promise<DeviceRow> =>
    prisma.attendanceDevice.create({ data, select: DEVICE_SELECT });

export const findDeviceId = (id: string) => prisma.attendanceDevice.findUnique({ where: { id }, select: { id: true } });

export const findDevicesByIds = (ids: string[]) =>
    prisma.attendanceDevice.findMany({
        where: { id: { in: ids } },
        select: { id: true, mac_address: true, timezone: true },
    });

export const updateDeviceRow = (id: string, data: Prisma.AttendanceDeviceUncheckedUpdateInput): Promise<DeviceRow> =>
    prisma.attendanceDevice.update({ where: { id }, data, select: DEVICE_SELECT });

export const deleteDeviceRow = (id: string) => prisma.attendanceDevice.delete({ where: { id } });

export const findDeviceBasic = (id: string) =>
    prisma.attendanceDevice.findUnique({
        where: { id },
        select: { id: true, name: true, mac_address: true },
    });

export const findDeviceWithTimezone = (id: string) =>
    prisma.attendanceDevice.findUnique({
        where: { id },
        select: { id: true, timezone: true },
    });
