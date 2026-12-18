import type { Prisma } from '@prisma/client';
import { prisma } from 'config/database.config';
import { LIST_SELECT, LIST_SELECT_WITH_DEVICE } from './records.constants';

export type AttendanceRow = Prisma.AttendanceGetPayload<{ select: typeof LIST_SELECT }>;
export type AttendanceRowWithDevice = Prisma.AttendanceGetPayload<{ select: typeof LIST_SELECT_WITH_DEVICE }>;

export const findAttendanceByIds = (ids: string[]): Promise<AttendanceRowWithDevice[]> =>
    prisma.attendance.findMany({ where: { id: { in: ids } }, select: LIST_SELECT_WITH_DEVICE });

export const findAttendanceInRange = (employeeId: string, start: Date, end: Date): Promise<AttendanceRowWithDevice[]> =>
    prisma.attendance.findMany({
        where: { employee_id: employeeId, checked_at: { gte: start, lte: end } },
        select: LIST_SELECT_WITH_DEVICE,
        orderBy: { checked_at: 'asc' },
    });

const SUMMARY_ROWS_SELECT = {
    checked_at: true,
    device: { select: { id: true, name: true, mac_address: true } },
};

export type SummaryRow = Prisma.AttendanceGetPayload<{ select: typeof SUMMARY_ROWS_SELECT }>;

export const findAttendanceSummaryRows = (
    employeeId: string,
    start: Date,
    end: Date,
    deviceId?: string,
): Promise<SummaryRow[]> =>
    prisma.attendance.findMany({
        where: {
            employee_id: employeeId,
            checked_at: { gte: start, lte: end },
            ...(deviceId && { device_id: deviceId }),
        },
        select: SUMMARY_ROWS_SELECT,
        orderBy: { checked_at: 'asc' },
    });

export const findEmployeeBasic = (employeeId: string) =>
    prisma.employee.findUnique({
        where: { id: employeeId },
        select: { id: true, deleted_at: true },
    });

export const findEmployeesBasic = (employeeIds: string[]) =>
    prisma.employee.findMany({
        where: { id: { in: employeeIds } },
        select: { id: true, deleted_at: true },
    });

export const createAttendanceRows = (data: Prisma.AttendanceUncheckedCreateInput[]): Promise<AttendanceRow[]> =>
    prisma.$transaction(data.map((row) => prisma.attendance.create({ data: row, select: LIST_SELECT })));
