import { prisma } from 'config/database.config';
import { getDeviceNamespace } from 'core/socket';
import logger from 'util/logger.util';
import { PHOTO_RECORD_NAMES } from 'modules/employees/employees.record';
import { DEVICE_ROOM } from './devices.constants';

const DEVICE_EMPLOYEE_SELECT = {
    id: true,
    name: true,
    designation: true,
    gender: true,
    birth_date: true,
    deleted_at: true,
    created_at: true,
    updated_at: true,
    records: {
        where: { type: 'PHOTO' as const, name: PHOTO_RECORD_NAMES.photo },
        select: { data: true, updated_at: true },
        orderBy: { created_at: 'desc' as const },
        take: 1,
    },
};

type DeviceEmployeeRow = {
    id: string;
    name: string;
    designation: string | null;
    gender: string;
    birth_date: Date | null;
    deleted_at: Date | null;
    created_at: Date;
    updated_at: Date;
    records: { data: string | null; updated_at: Date }[];
};

export interface DeviceEmployee {
    id: string;
    name: string;
    designation: string | null;
    gender: string;
    birth_date: Date | null;
    photo: string | null;
    deleted_at: Date | null;
    created_at: Date;
    updated_at: Date;
}

export const deviceEmployeePhotoPath = (deviceId: string, employeeId: string, name: string): string =>
    `/attendance/devices/${deviceId}/employees/${employeeId}/photo?v=${encodeURIComponent(name)}`;

export const shapeDeviceEmployee = (deviceId: string, row: DeviceEmployeeRow): DeviceEmployee => {
    const photo = row.records[0]?.data ? row.records[0] : null;
    return {
        id: row.id,
        name: row.name,
        designation: row.designation,
        gender: row.gender,
        birth_date: row.birth_date,
        photo: photo ? deviceEmployeePhotoPath(deviceId, row.id, photo.data!) : null,
        deleted_at: row.deleted_at,
        created_at: row.created_at,
        updated_at: photo && photo.updated_at > row.updated_at ? photo.updated_at : row.updated_at,
    };
};

const DEVICE_LIST_KEYS = [
    'id',
    'name',
    'designation',
    'photo',
    'gender',
    'birth_date',
    'deleted_at',
    'created_at',
    'updated_at',
] as const;

export const pickDeviceListEmployee = <T extends Record<string, unknown>>(employee: T) =>
    Object.fromEntries(DEVICE_LIST_KEYS.filter((key) => key in employee).map((key) => [key, employee[key]]));

const findDeviceEmployee = (id: string): Promise<DeviceEmployeeRow | null> =>
    prisma.employee.findFirst({ where: { id, deleted_at: null }, select: DEVICE_EMPLOYEE_SELECT });

export const readDeviceEmployeeKeys = async (id: string): Promise<string | null> => {
    const row = await findDeviceEmployee(id);
    if (!row) return null;
    return JSON.stringify([
        row.name,
        row.designation,
        row.gender,
        row.birth_date?.toISOString() ?? null,
        row.records[0]?.data ?? null,
    ]);
};

export const findDeviceEmployeePhoto = async (
    employeeId: string,
): Promise<{ employee: boolean; photo: string | null }> => {
    const row = await findDeviceEmployee(employeeId);
    return { employee: row !== null, photo: row?.records[0]?.data ?? null };
};

const DEVICE_ROOM_PREFIX = DEVICE_ROOM('');

const connectedDeviceIds = (): string[] => {
    const rooms = getDeviceNamespace()?.adapter.rooms;
    if (!rooms) return [];
    return [...rooms.keys()].flatMap((room) =>
        room.startsWith(DEVICE_ROOM_PREFIX) ? [room.slice(DEVICE_ROOM_PREFIX.length)] : [],
    );
};

export async function emitDeviceEmployee(
    event: 'employees:create' | 'employees:modify' | 'employees:reactivate',
    employeeId: string,
): Promise<void> {
    const deviceIds = connectedDeviceIds();
    if (!deviceIds.length) return;
    try {
        const row = await findDeviceEmployee(employeeId);
        if (!row) return;
        const namespace = getDeviceNamespace()!;
        deviceIds.forEach((deviceId) =>
            namespace.to(DEVICE_ROOM(deviceId)).emit(event, { employee: shapeDeviceEmployee(deviceId, row) }),
        );
    } catch (error) {
        logger.warn(`[Devices] Could not emit ${event}: ${(error as Error).message}`);
    }
}

export const emitDeviceEmployeeRemoval = async (employeeId: string): Promise<void> => {
    const deviceIds = connectedDeviceIds();
    if (!deviceIds.length) return;
    try {
        const row = await prisma.employee.findUnique({ where: { id: employeeId }, select: { deleted_at: true } });
        getDeviceNamespace()!
            .to(deviceIds.map(DEVICE_ROOM))
            .emit('employees:deactivate', { id: employeeId, deleted_at: row?.deleted_at ?? null });
    } catch (error) {
        logger.warn(`[Devices] Could not emit employees:deactivate: ${(error as Error).message}`);
    }
};
