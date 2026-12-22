import { Prisma } from '@prisma/client';
import { prisma } from 'config/database.config';
import { DEVICE_MAX, TIMEZONE } from 'config/env.config';
import { anySearchTermSql, searchIndexedDateSql } from 'util/searchSql';
import DEVICE_COUNTRIES from 'util/deviceCountries.json';
import { err } from 'util/errors.util';
import { sortDevicesByName } from 'util/deviceOrder';
import { DEVICE_SELECT, SYSTEM_DEVICE_ID } from './devices.constants';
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
