import type { Prisma } from '@prisma/client';
import { prisma } from 'config/database.config';
import { LIST_SELECT, REGISTRY_SELECT, DETAIL_SELECT, SEARCH_LIST_SELECT } from './employees.constants';
import { EMPLOYEE_SETTING_TYPE } from 'util/types.util';
import { PHOTO_RECORD_NAMES } from './employees.record';

const AVATAR_SELECT = {
    ...LIST_SELECT,
    break_duration: true,
    email: true,
};

const DETAIL_SELECT_WITH_DELETED = { ...DETAIL_SELECT, deleted_at: true };

export type ListEmployeeRow = Prisma.EmployeeGetPayload<{ select: typeof LIST_SELECT }>;
export type DetailEmployeeRowWithDeleted = Prisma.EmployeeGetPayload<{ select: typeof DETAIL_SELECT_WITH_DELETED }>;
export type AvatarEmployeeRow = Prisma.EmployeeGetPayload<{ select: typeof AVATAR_SELECT }>;
export type SearchEmployeeRow = Prisma.EmployeeGetPayload<{ select: typeof SEARCH_LIST_SELECT }>;

export const findAllForList = (where: Prisma.EmployeeWhereInput) =>
    prisma.employee.findMany({ where, select: REGISTRY_SELECT, orderBy: [{ created_at: 'asc' }, { id: 'asc' }] });

export const findRegistryByIds = (ids: string[]) =>
    prisma.employee.findMany({ where: { id: { in: ids } }, select: REGISTRY_SELECT });

export const findByIds = (ids: string[]): Promise<ListEmployeeRow[]> =>
    prisma.employee.findMany({ where: { id: { in: ids } }, select: LIST_SELECT });

export const findByPhones = (phones: string[]): Promise<{ id: string; phone: string; deleted_at: Date | null }[]> =>
    prisma.employee.findMany({
        where: { phone: { in: phones } },
        select: { id: true, phone: true, deleted_at: true },
    });

export const findDetailById = (id: string): Promise<DetailEmployeeRowWithDeleted | null> =>
    prisma.employee.findUnique({
        where: { id },
        select: DETAIL_SELECT_WITH_DELETED,
    });

export const createEmployeeRow = (data: Prisma.EmployeeUncheckedCreateInput): Promise<DetailEmployeeRowWithDeleted> =>
    prisma.employee.create({ data, select: { ...DETAIL_SELECT_WITH_DELETED } });

export const findForUpdateCheck = (id: string) =>
    prisma.employee.findUnique({
        where: { id },
        select: {
            id: true,
            deleted_at: true,
            name: true,
            designation: true,
            department: true,
            phone: true,
            email: true,
            settings: { where: { name: EMPLOYEE_SETTING_TYPE.IS_OWNER }, select: { name: true, status: true } },
        },
    });

export const countOtherOwners = (excludeId: string): Promise<number> =>
    prisma.employeeSetting.count({
        where: {
            name: EMPLOYEE_SETTING_TYPE.IS_OWNER,
            status: true,
            employee_id: { not: excludeId },
            employee: { deleted_at: null },
        },
    });

export const updateEmployeeDetail = (
    id: string,
    data: Prisma.EmployeeUncheckedUpdateInput,
): Promise<DetailEmployeeRowWithDeleted> =>
    prisma.employee.update({ where: { id }, data, select: { ...DETAIL_SELECT_WITH_DELETED } });

export const deactivateEmployeeRow = (id: string) =>
    prisma.employee.update({ where: { id }, data: { deleted_at: new Date() } });

export const findForRestoreCheck = (id: string) =>
    prisma.employee.findUnique({ where: { id }, select: { id: true, deleted_at: true } });

export const restoreEmployeeRow = (id: string) => prisma.employee.update({ where: { id }, data: { deleted_at: null } });

const lockEmployee = (tx: Prisma.TransactionClient, id: string) =>
    tx.$queryRaw`SELECT 1 FROM "Employee" WHERE id = ${id} FOR UPDATE`;

const imageRecordNames = async (tx: Prisma.TransactionClient, employeeId: string) => [
    ...new Set(
        (
            await tx.employeeRecord.findMany({
                where: { employee_id: employeeId, type: 'PHOTO' },
                select: { data: true },
            })
        )
            .map(({ data }) => data)
            .filter((name): name is string => !!name),
    ),
];

export const replacePhotoRecords = (
    employeeId: string,
    name: string,
    current: string | null,
): Promise<{ employee: AvatarEmployeeRow; previous: string[] } | null> =>
    prisma.$transaction(async (tx) => {
        await lockEmployee(tx, employeeId);
        const previous = await imageRecordNames(tx, employeeId);
        if (current === null ? previous.length > 0 : !previous.includes(current)) return null;
        await tx.employeeRecord.deleteMany({
            where: { employee_id: employeeId, type: 'PHOTO' },
        });
        await tx.employeeRecord.createMany({
            data: Object.values(PHOTO_RECORD_NAMES).map((recordName) => ({
                employee_id: employeeId,
                type: 'PHOTO' as const,
                name: recordName,
                data: name,
            })),
        });
        const employee = await tx.employee.findUniqueOrThrow({ where: { id: employeeId }, select: AVATAR_SELECT });
        return { employee, previous: previous.filter((previousName) => previousName !== name) };
    });

export const removePhotoRecords = (
    employeeId: string,
    name: string,
): Promise<{ employee: AvatarEmployeeRow; removed: boolean }> =>
    prisma.$transaction(async (tx) => {
        await lockEmployee(tx, employeeId);
        const { count } = await tx.employeeRecord.deleteMany({
            where: { employee_id: employeeId, type: 'PHOTO', data: name },
        });
        const employee = await tx.employee.findUniqueOrThrow({ where: { id: employeeId }, select: AVATAR_SELECT });
        return { employee, removed: count > 0 };
    });

const noteForStorage = (content: string): Prisma.InputJsonValue => {
    if (!content.trimStart().startsWith('{')) return content;
    try {
        const parsed = JSON.parse(content);
        if (
            parsed?.format === 'workflow.note' &&
            parsed.version === 1 &&
            ['left', 'center', 'right', 'justify'].includes(parsed.alignment) &&
            parsed.content?.type === 'doc'
        ) {
            return parsed as Prisma.InputJsonObject;
        }
    } catch {
        // Legacy notes can contain arbitrary text.
    }
    return content;
};

export const updateNoteRow = (id: string, content: string) =>
    prisma.employee.update({ where: { id }, data: { note: noteForStorage(content) } });

export const findConflicts = (
    where: Prisma.EmployeeWhereInput,
    select: Prisma.EmployeeSelect,
): Promise<Array<Record<string, unknown>>> => prisma.employee.findMany({ where, select });

export const findDocumentRecord = (employeeId: string, recordId: string) =>
    prisma.employeeRecord.findFirst({
        where: { id: recordId, employee_id: employeeId, type: 'DOCUMENT' },
        select: { id: true, data: true },
    });

export const findDocumentRecordsForShape = (employeeId: string) =>
    prisma.employeeRecord.findMany({
        where: { employee_id: employeeId, type: 'DOCUMENT' },
        select: { id: true, name: true, number: true, data: true, type: true },
    });

export const findDocumentRecordsList = (employeeId: string) =>
    prisma.employeeRecord.findMany({
        where: { employee_id: employeeId, type: 'DOCUMENT' },
        select: { id: true, data: true },
    });

export const setDocumentRecordFile = (
    employeeId: string,
    recordId: string,
    name: string,
    current: string | null,
): Promise<{ status: 'missing' | 'stale' } | { status: 'saved'; employee: ListEmployeeRow; previous: string | null }> =>
    prisma.$transaction(async (tx) => {
        await lockEmployee(tx, employeeId);
        const record = await tx.employeeRecord.findFirst({
            where: { id: recordId, employee_id: employeeId, type: 'DOCUMENT' },
            select: { data: true },
        });
        if (!record) return { status: 'missing' as const };
        if (record.data !== current) return { status: 'stale' as const };
        await tx.employeeRecord.update({ where: { id: recordId }, data: { data: name } });
        const employee = await tx.employee.findUniqueOrThrow({ where: { id: employeeId }, select: LIST_SELECT });
        return { status: 'saved' as const, employee, previous: record.data };
    });

export const clearDocumentRecordFile = (
    employeeId: string,
    name: string,
): Promise<{ employee: ListEmployeeRow; removed: boolean }> =>
    prisma.$transaction(async (tx) => {
        await lockEmployee(tx, employeeId);
        const { count } = await tx.employeeRecord.updateMany({
            where: { employee_id: employeeId, type: 'DOCUMENT', data: name },
            data: { data: null },
        });
        const employee = await tx.employee.findUniqueOrThrow({ where: { id: employeeId }, select: LIST_SELECT });
        return { employee, removed: count > 0 };
    });

export const findForSearch = (where: Prisma.EmployeeWhereInput, order: string): Promise<SearchEmployeeRow[]> =>
    prisma.employee.findMany({
        where,
        select: SEARCH_LIST_SELECT,
        orderBy: { created_at: order === 'OLDEST' ? 'asc' : 'desc' },
    });

export const findByIdsForSearch = (ids: string[]): Promise<SearchEmployeeRow[]> =>
    prisma.employee.findMany({ where: { id: { in: ids } }, select: SEARCH_LIST_SELECT });
