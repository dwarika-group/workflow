import { Prisma } from '@prisma/client';
import { prisma } from 'config/database.config';
import { DEVICE_MAX, TIMEZONE } from 'config/env.config';
import { anySearchTermSql, searchIndexedDateSql } from 'util/searchSql';
import DEVICE_COUNTRIES from 'util/deviceCountries.json';
import { err } from 'util/errors.util';
import { sortDevicesByName } from 'util/deviceOrder';
import { DEVICE_SCREENSAVER_MAX } from 'util/deviceScreensavers';
import {
    DEVICE_SCREENSAVER_ORDER,
    DEVICE_SCREENSAVER_SELECT,
    DEVICE_SELECT,
    SYSTEM_DEVICE_ID,
} from './devices.constants';
import type { DeviceFormBody, DeviceOrder } from './devices.validation';

export type DeviceRow = Prisma.AttendanceDeviceGetPayload<{ select: typeof DEVICE_SELECT }>;

export const findDevicesForList = async (order: DeviceOrder): Promise<DeviceRow[]> =>
    sortDevicesByName(await prisma.attendanceDevice.findMany({ select: DEVICE_SELECT }), order);

const countryZones = (term: string): string[] =>
    DEVICE_COUNTRIES.filter(({ name }) => name.toLowerCase().includes(term)).flatMap(({ timezones }) =>
        timezones.map(({ name }) => name),
    );

function matchesTerm(term: string, pattern: string) {
    const zones = countryZones(term);
    return Prisma.sql`(
        lower(device.name) LIKE ${pattern}
        OR lower(device.timezone) LIKE ${pattern}
        OR lower(replace(replace(device.timezone, '_', ' '), '/', ' ')) LIKE ${pattern}
        ${zones.length ? Prisma.sql`OR device.timezone IN (${Prisma.join(zones)})` : Prisma.empty}
        OR lower(device.status::text) LIKE ${pattern}
        OR ${searchIndexedDateSql(Prisma.sql`device.created_at`, term, pattern, TIMEZONE)}
    )`;
}

export async function findOrderedDeviceIds(order: DeviceOrder, terms: readonly string[]): Promise<string[]> {
    const rows = await prisma.$queryRaw<{ id: string; name: string }[]>`
        SELECT device.id, device.name FROM "AttendanceDevice" device
        WHERE device.id <> ${SYSTEM_DEVICE_ID}
        AND ${anySearchTermSql(terms, matchesTerm)}
    `;
    return sortDevicesByName(rows, order).map(({ id }) => id);
}

export const findDevicesByIds = (ids: string[]): Promise<DeviceRow[]> =>
    prisma.attendanceDevice.findMany({
        where: { id: { in: ids } },
        select: DEVICE_SELECT,
    });

export const countUserDevices = (client: Prisma.TransactionClient = prisma): Promise<number> =>
    client.attendanceDevice.count({ where: { id: { not: SYSTEM_DEVICE_ID } } });

export const createDeviceRow = (data: DeviceFormBody): Promise<DeviceRow> =>
    prisma.$transaction(async (tx) => {
        await tx.$queryRaw`SELECT pg_advisory_xact_lock(hashtext('attendance-device'))::text`;
        if ((await countUserDevices(tx)) >= DEVICE_MAX) throw err('Device limit reached.', 409);
        return tx.attendanceDevice.create({ data, select: DEVICE_SELECT });
    });

export const updateDeviceRow = (id: string, data: DeviceFormBody): Promise<DeviceRow | null> =>
    prisma.$transaction(async (tx) => {
        if (!(await tx.attendanceDevice.findUnique({ where: { id }, select: { id: true } }))) return null;
        return tx.attendanceDevice.update({ where: { id }, data, select: DEVICE_SELECT });
    });

const lockDevice = async (tx: Prisma.TransactionClient, id: string): Promise<boolean> =>
    (await tx.$queryRaw<unknown[]>`SELECT 1 FROM "AttendanceDevice" WHERE id = ${id} FOR UPDATE`).length > 0;

export type ScreensaverRow = Prisma.AttendanceDeviceScreensaverGetPayload<{ select: typeof DEVICE_SCREENSAVER_SELECT }>;

const findScreensavers = (client: Prisma.TransactionClient, deviceId: string): Promise<ScreensaverRow[]> =>
    client.attendanceDeviceScreensaver.findMany({
        where: { device_id: deviceId },
        select: DEVICE_SCREENSAVER_SELECT,
        orderBy: DEVICE_SCREENSAVER_ORDER,
    });

export const findDeviceScreensavers = (deviceId: string): Promise<ScreensaverRow[]> =>
    findScreensavers(prisma, deviceId);

export const findScreensaversByIds = (ids: string[]): Promise<ScreensaverRow[]> =>
    prisma.attendanceDeviceScreensaver.findMany({ where: { id: { in: ids } }, select: DEVICE_SCREENSAVER_SELECT });

export type ScreensaverWrite =
    | { status: 'gone' | 'missing' | 'full' }
    | { status: 'saved'; id: string; before: ScreensaverRow[]; after: ScreensaverRow[] };

export const createDeviceScreensaverRow = (deviceId: string, name: string, data: string): Promise<ScreensaverWrite> =>
    prisma.$transaction(async (tx) => {
        if (!(await lockDevice(tx, deviceId))) return { status: 'gone' as const };
        const before = await findScreensavers(tx, deviceId);
        if (before.length >= DEVICE_SCREENSAVER_MAX) return { status: 'full' as const };
        const { id } = await tx.attendanceDeviceScreensaver.create({
            data: { device_id: deviceId, name, data },
            select: { id: true },
        });
        return { status: 'saved' as const, id, before, after: await findScreensavers(tx, deviceId) };
    });

export const updateDeviceScreensaverRow = (
    deviceId: string,
    filename: string,
    name: string,
): Promise<ScreensaverWrite> =>
    prisma.$transaction(async (tx) => {
        if (!(await lockDevice(tx, deviceId))) return { status: 'gone' as const };
        const before = await findScreensavers(tx, deviceId);
        const screensaver = before.find((row) => row.data === filename);
        if (!screensaver) return { status: 'missing' as const };
        await tx.attendanceDeviceScreensaver.update({ where: { id: screensaver.id }, data: { name } });
        return { status: 'saved' as const, id: screensaver.id, before, after: await findScreensavers(tx, deviceId) };
    });

export const deleteDeviceScreensaverRow = (
    deviceId: string,
    filename: string,
): Promise<{ id: string; before: ScreensaverRow[]; after: ScreensaverRow[] } | null> =>
    prisma.$transaction(async (tx) => {
        if (!(await lockDevice(tx, deviceId))) return null;
        const before = await findScreensavers(tx, deviceId);
        const screensaver = before.find((row) => row.data === filename);
        if (!screensaver) return null;
        await tx.attendanceDeviceScreensaver.delete({ where: { id: screensaver.id } });
        return { id: screensaver.id, before, after: await findScreensavers(tx, deviceId) };
    });

const LINKED_ROW_ERRORS = new Set(['P2003', 'P2039']);

export const deleteDeviceRow = async (id: string): Promise<boolean> => {
    try {
        return (await prisma.attendanceDevice.deleteMany({ where: { id } })).count > 0;
    } catch (error) {
        if (error instanceof Prisma.PrismaClientKnownRequestError && LINKED_ROW_ERRORS.has(error.code)) {
            throw err('Device has attendance records.', 409);
        }
        throw error;
    }
};
