import { invalidatePerformanceSearches } from 'modules/performance/performance.cache';
import { buildYearWhere } from 'util/search.util';
import { invalidateChainlistPeopleSearches } from 'modules/chainlists/chainlists.cache';
import { Prisma } from '@prisma/client';
import { MODULES, type AuthUser, type ModuleName } from 'util/types.util';
import { EMPLOYEE_SETTING_TYPE, readSetting } from 'util/types.util';
import { dropCached, dropCachedPattern, readCached } from 'util/cacheBuild.util';
import { err } from 'util/errors.util';
import { cacheAsideList } from 'util/list.util';
import { readCachedItems } from 'util/cacheItems.util';
import {
    EMPLOYEES_LIST_KEY,
    EMPLOYEES_LIST_PATTERN,
    EMPLOYEE_ITEM_KEY,
    EMPLOYEE_DETAIL_KEY,
} from './employees.constants';
import { invalidateBroadcastSearches } from 'modules/broadcasts/broadcasts.cache';
import { invalidatePipelineSearches } from 'modules/pipelines/pipelines.list';
import { invalidateChecklistSearches } from 'modules/checklists/checklists.cache';
import { STORAGE_DEFAULT_AMOUNT } from 'modules/storage/storage.constants';
import { CLOUD_STORAGE_MAX } from 'config/env.config';
import { normalizeStorageAmount } from 'util/storageLimits';
import { invalidateAllStorageSearches } from 'modules/storage/storage.cache';
import { readStorageSummary } from 'modules/storage/storage.service';
import type { StorageSummary } from 'modules/storage/storage.types';
import { invalidateSchedule } from 'util/office.util';
import { invalidateEmployeeSummary } from 'modules/attendance/records/records.service';
import { invalidateLeaderboard } from 'modules/performance/leaderboard/leaderboard.service';
import { invalidateAnalyze } from 'modules/performance/analyze/analyze.service';
import type { EmployeeFileType, RecordEntry } from './employees.record';
import { imageNames, documentRecords } from './employees.record';
import type { MemberEntry } from './employees.member';
import type { AddressEntry } from './employees.address';
import type { AccountEntry } from './employees.account';
import { refreshEmployeeCache } from './employees.cache';
import type {
    PermissionInput,
    CreateBody,
    UpdateBody,
    CheckBody,
    ShapedEmployee,
    CheckResult,
    FileUploadResult,
    SocketOnlyResult,
    EmployeeMutationResult,
} from './employees.types';
import { invalidatePermissions, invalidateUser, revokeAllRefreshTokens } from 'util/token.util';
import {
    claimAvatarUpload,
    claimEmployeeRecordUpload,
    queueAvatarDeletion,
    queueEmployeeRecordFileDeletions,
    uploadAvatar,
    saveEmployeeRecordFile,
} from './employees.storage';
import {
    createEmployeeRow,
    deactivateEmployeeRow,
    findAllForList,
    findRegistryByIds,
    findConflicts,
    findDetailById,
    findDocumentRecord,
    findDocumentRecordsList,
    findDocumentRecordsForShape,
    findForRestoreCheck,
    findForUpdateCheck,
    countOtherOwners,
    restoreEmployeeRow,
    replacePhotoRecords,
    removePhotoRecords,
    updateEmployeeDetail,
    setDocumentRecordFile,
    clearDocumentRecordFile,
    updateNoteRow,
} from './employees.model';
import {
    shapeEmployee,
    shapeListEmployee,
    shapeSocketEmployee,
    shapeSocketEmployeeWithImages,
    withoutPrivateFields,
} from './employees.view';
import { withLatestEmployeeActivity } from './employees.activity';

type PermissionRowInput = { name: ModuleName; status: 'READ' | 'WRITE'; amount: number | null };

const buildPermissions = (permissions: PermissionInput[] | undefined): PermissionRowInput[] =>
    (permissions ?? []).map((p) => ({
        name: p.module,
        status: p.module === 'STORAGE' ? 'WRITE' : p.type,
        amount: p.module === 'STORAGE' ? p.amount! : null,
    }));

const ownerStorageAmount = (permissions: PermissionInput[] | undefined, current?: number | null): number =>
    normalizeStorageAmount(
        permissions?.find((p) => p.module === 'STORAGE')?.amount ?? current ?? STORAGE_DEFAULT_AMOUNT,
        CLOUD_STORAGE_MAX,
    );

const ownerPermissions = (storage: number): PermissionRowInput[] =>
    MODULES.map((module) => ({
        name: module,
        status: 'WRITE' as const,
        amount: module === 'STORAGE' ? storage : null,
    }));

const storageAmountOf = (rows: PermissionRowInput[]): number | undefined =>
    rows.find((row) => row.name === 'STORAGE')?.amount ?? undefined;

const splitOffFields = <T extends Record<string, unknown>>(
    data: T,
    fields: string[],
): { rest: T; raw: Record<string, unknown> } => {
    const rest = { ...data } as Record<string, unknown>;
    const raw: Record<string, unknown> = {};
    for (const field of fields) {
        if (field in rest) {
            raw[field] = rest[field];
            delete rest[field];
        }
    }
    return { rest: rest as T, raw };
};

const LIST_FIELDS = ['records', 'members', 'addresses', 'accounts'];
const SETTING_FIELDS = ['setting_birthday_wish', 'setting_generate_attendance', 'setting_task_reminders', 'is_owner'];

const isNonEmpty = (v: unknown): v is string => typeof v === 'string' && v.trim().length > 0;

const nonEmptyRecord = (e: RecordEntry) => isNonEmpty(e.name);

const buildRecordsWrite = (entries: RecordEntry[], documentIds: Set<string>) => {
    const kept = entries.map((e) => (e.id && documentIds.has(e.id) ? e : { ...e, id: undefined }));
    const keepIds = kept.map((e) => e.id).filter((id): id is string => !!id);
    return {
        deleteMany: { type: 'DOCUMENT' as const, ...(keepIds.length > 0 ? { id: { notIn: keepIds } } : {}) },
        upsert: kept.map((e) => ({
            where: { id: e.id ?? '' },
            create: { name: e.name, number: e.number, type: 'DOCUMENT' as const },
            update: { name: e.name, number: e.number },
        })),
    };
};

const nonEmptyMember = (e: MemberEntry) => isNonEmpty(e.name);
const nonEmptyAddress = (e: AddressEntry) => isNonEmpty(e.address);
const nonEmptyAccount = (e: AccountEntry) =>
    [e.account_name, e.bank_name, e.account_no, e.ifsc_no, e.branch_name, e.branch_city].some(isNonEmpty);

const asList = <T>(raw: Record<string, unknown>, field: string, isValid: (e: T) => boolean): T[] =>
    ((raw[field] as T[] | undefined) ?? []).filter(isValid);

const MISSING_EMPLOYEE = 'Employee no longer exists.';
const LAST_OWNER = 'At least one system owner must remain in the app';

const throwIfDuplicate = (e: unknown): never => {
    if (e instanceof Prisma.PrismaClientKnownRequestError && e.code === 'P2002') {
        const fields = Array.isArray(e.meta?.target) ? e.meta.target : [];
        throw Object.assign(new Error('Values already in use.'), { code: 409, error: { fields } });
    }
    if (e instanceof Prisma.PrismaClientKnownRequestError && e.code === 'P2025') throw err(MISSING_EMPLOYEE, 404);
    throw e;
};

const withStorage = (storage: StorageSummary | null): { storage?: StorageSummary } => (storage ? { storage } : {});

export const readSessionEmployee = async ({ id, note }: Pick<AuthUser, 'id' | 'note'>) => {
    const shaped = (await readCachedItems(EMPLOYEE_ITEM_KEY, [id], findRegistryByIds, shapeListEmployee)).get(id);
    if (!shaped) throw err(MISSING_EMPLOYEE, 404);
    const [employee] = await withLatestEmployeeActivity([shaped]);
    const visible = employee!.permissions.some(({ module }) => module === 'EMPLOYEES')
        ? employee!
        : withoutPrivateFields(employee!);
    return { ...visible, note, ...withStorage(await readStorageSummary(id)) };
};

export type SessionEmployee = Awaited<ReturnType<typeof readSessionEmployee>>;

export const listEmployees = async (page: number = 1, year?: number) => {
    const { items, pagination } = await cacheAsideList({
        idsKey: EMPLOYEES_LIST_KEY(year),
        itemKey: EMPLOYEE_ITEM_KEY,
        page,
        rebuild: () => findAllForList(buildYearWhere(year)),
        fetchMissing: findRegistryByIds,
        shape: shapeListEmployee,
    });
    // Presence changes independently of the cached directory fields.
    return { employees: await withLatestEmployeeActivity(items), pagination };
};

export const read = async (id: string): Promise<ShapedEmployee> => {
    const shaped = await readCached(EMPLOYEE_DETAIL_KEY(id), async () => {
        const employee = await findDetailById(id);
        if (!employee) throw err('Employee could not be found.', 404);
        return shapeEmployee(employee);
    });
    const [employee] = await withLatestEmployeeActivity([shaped]);
    return employee!;
};

export const readWithStorage = async (id: string) => {
    const [employee, storage] = await Promise.all([read(id), readStorageSummary(id)]);
    return { ...employee, ...withStorage(storage) };
};

export const createEmployee = async (
    { permissions, ...userData }: CreateBody,
    actingIsOwner: boolean,
): Promise<EmployeeMutationResult> => {
    const { rest: afterLists, raw: listRaw } = splitOffFields(userData, LIST_FIELDS);
    const { rest, raw: settingRaw } = splitOffFields(afterLists, SETTING_FIELDS);

    const recordCreates = asList<RecordEntry>(listRaw, 'records', nonEmptyRecord).map((e) => ({
        name: e.name,
        number: e.number,
        type: 'DOCUMENT' as const,
    }));
    const memberCreates = asList<MemberEntry>(listRaw, 'members', nonEmptyMember);
    const addressCreates = asList<AddressEntry>(listRaw, 'addresses', nonEmptyAddress);
    const accountCreates = asList<AccountEntry>(listRaw, 'accounts', nonEmptyAccount);
    const settingBirthdayWish = (settingRaw.setting_birthday_wish as boolean | undefined) ?? true;
    const settingGenerateAttendance = (settingRaw.setting_generate_attendance as boolean | undefined) ?? false;
    const settingTaskReminders = (settingRaw.setting_task_reminders as boolean | undefined) ?? true;

    const wantsOwner = (settingRaw.is_owner as boolean | undefined) ?? false;
    if (wantsOwner && !actingIsOwner) throw err('Only owners can change ownership.', 403);

    const permissionRows = wantsOwner
        ? ownerPermissions(ownerStorageAmount(permissions))
        : buildPermissions(permissions);
    const storage = storageAmountOf(permissionRows);

    try {
        const employee = await createEmployeeRow({
            ...rest,
            ...(storage !== undefined ? { storage } : {}),
            permissions: { create: permissionRows },
            settings: {
                create: [
                    { name: EMPLOYEE_SETTING_TYPE.BIRTHDAY_WISH, status: settingBirthdayWish },
                    { name: EMPLOYEE_SETTING_TYPE.GENERATE_ATTENDANCE, status: settingGenerateAttendance },
                    { name: EMPLOYEE_SETTING_TYPE.TASK_REMINDERS, status: settingTaskReminders },
                    { name: EMPLOYEE_SETTING_TYPE.IS_OWNER, status: wantsOwner },
                ],
            },
            ...(recordCreates.length > 0 ? { records: { create: recordCreates } } : {}),
            ...(memberCreates.length > 0 ? { members: { create: memberCreates } } : {}),
            ...(addressCreates.length > 0 ? { addresses: { create: addressCreates } } : {}),
            ...(accountCreates.length > 0 ? { accounts: { create: accountCreates } } : {}),
        } as Prisma.EmployeeUncheckedCreateInput);
        await Promise.all([
            dropCachedPattern(EMPLOYEES_LIST_PATTERN),
            refreshEmployeeCache(employee.id),
            invalidateLeaderboard(),
        ]);
        const shaped = shapeEmployee(employee);
        return {
            employee: shaped,
            socketEmployee: shapeSocketEmployee(employee),
            records: recordCreates.length > 0 ? shaped.records : null,
        };
    } catch (e) {
        return throwIfDuplicate(e);
    }
};

export const updateEmployee = async (
    id: string,
    { permissions, ...userData }: UpdateBody,
    actingIsOwner: boolean,
): Promise<EmployeeMutationResult> => {
    const exists = await findForUpdateCheck(id);

    if (!exists) throw err(MISSING_EMPLOYEE, 404);
    if (exists.deleted_at) throw err('Employee account is deactivated.', 409);
    const existingIsOwner = readSetting(exists.settings, EMPLOYEE_SETTING_TYPE.IS_OWNER);

    const { rest: afterLists, raw: listRaw } = splitOffFields(userData, LIST_FIELDS);
    const { rest, raw: settingRaw } = splitOffFields(afterLists, SETTING_FIELDS);

    let nextIsOwner = existingIsOwner;
    if ('is_owner' in settingRaw) {
        nextIsOwner = settingRaw.is_owner as boolean;
        if (nextIsOwner !== existingIsOwner) {
            if (!actingIsOwner) throw err('Only owners can change ownership.', 403);
            if (existingIsOwner && !nextIsOwner && (await countOtherOwners(id)) === 0) throw err(LAST_OWNER, 409);
        }
    }

    const settingUpserts: { name: string; status: boolean }[] = [];
    if ('setting_birthday_wish' in settingRaw) {
        settingUpserts.push({
            name: EMPLOYEE_SETTING_TYPE.BIRTHDAY_WISH,
            status: settingRaw.setting_birthday_wish as boolean,
        });
    }
    if ('setting_generate_attendance' in settingRaw) {
        settingUpserts.push({
            name: EMPLOYEE_SETTING_TYPE.GENERATE_ATTENDANCE,
            status: settingRaw.setting_generate_attendance as boolean,
        });
    }
    if ('setting_task_reminders' in settingRaw) {
        settingUpserts.push({
            name: EMPLOYEE_SETTING_TYPE.TASK_REMINDERS,
            status: settingRaw.setting_task_reminders as boolean,
        });
    }
    if ('is_owner' in settingRaw) settingUpserts.push({ name: EMPLOYEE_SETTING_TYPE.IS_OWNER, status: nextIsOwner });

    const permissionRows = nextIsOwner
        ? ownerPermissions(ownerStorageAmount(permissions, exists.storage))
        : permissions
          ? buildPermissions(permissions)
          : undefined;
    const permissionsUpdate = permissionRows ? { deleteMany: {}, create: permissionRows } : undefined;
    const storage = permissionRows ? storageAmountOf(permissionRows) : undefined;

    const recordsTouched = 'records' in listRaw;
    const recordsReplace = asList<RecordEntry>(listRaw, 'records', nonEmptyRecord);
    const keptRecordIds = new Set(recordsReplace.map((e) => e.id).filter((v): v is string => !!v));
    const documentRecordsBefore = recordsTouched ? await findDocumentRecordsList(id) : [];
    const documentIds = new Set(documentRecordsBefore.map((r) => r.id));
    const removedRecordNames = documentRecordsBefore
        .filter((r) => !keptRecordIds.has(r.id))
        .map((r) => r.data)
        .filter((name): name is string => !!name);
    const membersTouched = 'members' in listRaw;
    const addressTouched = 'addresses' in listRaw;
    const accountTouched = 'accounts' in listRaw;
    const membersReplace = membersTouched ? asList<MemberEntry>(listRaw, 'members', nonEmptyMember) : [];
    const addressReplace = asList<AddressEntry>(listRaw, 'addresses', nonEmptyAddress);
    const accountReplace = asList<AccountEntry>(listRaw, 'accounts', nonEmptyAccount);

    try {
        const employee = await updateEmployeeDetail(id, {
            ...rest,
            ...(permissionsUpdate ? { permissions: permissionsUpdate } : {}),
            ...(storage !== undefined ? { storage } : {}),
            ...(settingUpserts.length > 0
                ? {
                      settings: {
                          upsert: settingUpserts.map(({ name, status }) => ({
                              where: { employee_id_name: { employee_id: id, name } },
                              create: { name, status },
                              update: { status },
                          })),
                      },
                  }
                : {}),
            ...(recordsTouched ? { records: buildRecordsWrite(recordsReplace, documentIds) } : {}),
            ...(membersTouched ? { members: { deleteMany: {}, create: membersReplace } } : {}),
            ...(addressTouched ? { addresses: { deleteMany: {}, create: addressReplace } } : {}),
            ...(accountTouched ? { accounts: { deleteMany: {}, create: accountReplace } } : {}),
        } as Prisma.EmployeeUncheckedUpdateInput);
        if (removedRecordNames.length > 0) {
            await queueEmployeeRecordFileDeletions(id, removedRecordNames);
        }
        await Promise.all([
            refreshEmployeeCache(id),
            invalidatePermissions(id),
            invalidateUser(id),
            ...(employee.name !== exists.name ||
            employee.designation !== exists.designation ||
            employee.department !== exists.department ||
            employee.phone !== exists.phone ||
            employee.email !== exists.email
                ? [invalidateBroadcastSearches()]
                : []),
            invalidateSchedule(id),
            ...(employee.name !== exists.name ||
            employee.designation !== exists.designation ||
            employee.department !== exists.department
                ? [
                      invalidateChainlistPeopleSearches(),
                      invalidatePipelineSearches(),
                      invalidateChecklistSearches(),
                      invalidateAllStorageSearches(),
                      invalidatePerformanceSearches(),
                  ]
                : []),
            invalidateEmployeeSummary(id),
            invalidateAnalyze(id),
        ]);
        const shaped = shapeEmployee(employee);
        return {
            employee: shaped,
            socketEmployee: shapeSocketEmployee(employee),
            records: recordsTouched ? shaped.records : null,
        };
    } catch (e) {
        return throwIfDuplicate(e);
    }
};

export const deactivateEmployee = async (id: string): Promise<boolean> => {
    const exists = await findForUpdateCheck(id);
    if (!exists || exists.deleted_at) return false;
    if (readSetting(exists.settings, EMPLOYEE_SETTING_TYPE.IS_OWNER))
        throw err('Cannot deactivate primary account.', 409);
    if (!(await deactivateEmployeeRow(id))) return false;

    await Promise.all([
        refreshEmployeeCache(id),
        revokeAllRefreshTokens(id),
        invalidateUser(id),
        invalidateSchedule(id),
        invalidateChainlistPeopleSearches(),
        invalidateLeaderboard(),
    ]);
    return true;
};

export const restore = async (id: string): Promise<ShapedEmployee> => {
    const exists = await findForRestoreCheck(id);
    if (!exists) throw err(MISSING_EMPLOYEE, 404);
    if (!(await restoreEmployeeRow(id))) throw err('Employee is already active.', 409, { data: await read(id) });

    await Promise.all([
        refreshEmployeeCache(id),
        invalidateUser(id),
        invalidateChainlistPeopleSearches(),
        invalidateLeaderboard(),
    ]);
    return read(id);
};

const invalidateAvatarCaches = (id: string) =>
    Promise.all([refreshEmployeeCache(id), invalidateUser(id), invalidateEmployeeSummary(id), invalidateAnalyze(id)]);

const removePhoto = async (id: string, name: string): Promise<SocketOnlyResult | null> => {
    const employee = await removePhotoRecords(id, name);
    if (!employee) return null;
    await Promise.all([queueAvatarDeletion(id, name), invalidateAvatarCaches(id)]);
    return { socketEmployee: shapeSocketEmployeeWithImages(employee, imageNames(employee.records)), records: null };
};

const uploadPhoto = async (
    id: string,
    file: Express.Multer.File,
    current: string | null,
): Promise<FileUploadResult> => {
    const name = await uploadAvatar(file, id);
    const replaced = await replacePhotoRecords(id, name, current);
    if (replaced.status !== 'saved') {
        await queueAvatarDeletion(id, name);
        throw err(
            replaced.status === 'stale' ? 'Photo was already changed.' : MISSING_EMPLOYEE,
            replaced.status === 'stale' ? 409 : 404,
        );
    }
    const { employee, previous } = replaced;
    await claimAvatarUpload(id, name);
    await Promise.all(previous.map((previousName) => queueAvatarDeletion(id, previousName)));
    await invalidateAvatarCaches(id);
    return {
        name,
        socketEmployee: shapeSocketEmployeeWithImages(employee, { avatar: name, photo: name }),
        records: null,
    };
};

export const updateEmployeeNote = async (employeeId: string, content: string): Promise<void> => {
    await updateNoteRow(employeeId, content);
    await invalidateUser(employeeId);
};

const CHECKABLE_FIELDS = ['phone', 'email'] as const;

const isLastOwner = async (id: string): Promise<boolean> => {
    const existing = await findForUpdateCheck(id);
    if (!existing || !readSetting(existing.settings, EMPLOYEE_SETTING_TYPE.IS_OWNER)) return false;
    return (await countOtherOwners(id)) === 0;
};

const findUniqueConflicts = async (fields: CheckBody, excludeId: string | null): Promise<string[]> => {
    const toCheck = CHECKABLE_FIELDS.filter((f) => {
        const v = fields[f];
        return v && typeof v === 'string' && v.trim();
    });
    if (toCheck.length === 0) return [];

    const found = await findConflicts(
        {
            OR: toCheck.map((f) => ({ [f]: fields[f]!.trim() })),
            ...(excludeId ? { id: { not: excludeId } } : {}),
        },
        Object.fromEntries(toCheck.map((f) => [f, true])) as Prisma.EmployeeSelect,
    );
    return toCheck.filter((f) => found.some((e) => e[f] === fields[f]!.trim()));
};

export const checkEmployee = async (fields: CheckBody, excludeId: string | null): Promise<CheckResult> => {
    const [conflicts, lastOwner] = await Promise.all([
        findUniqueConflicts(fields, excludeId),
        fields.is_owner === false && excludeId ? isLastOwner(excludeId) : false,
    ]);
    return { conflicts: lastOwner ? [...conflicts, 'is_owner'] : conflicts };
};

const documentRecordsOf = async (employeeId: string) => documentRecords(await findDocumentRecordsForShape(employeeId));

const uploadDocument = async (
    employeeId: string,
    recordId: string | undefined,
    file: Express.Multer.File,
    current: string | null,
): Promise<FileUploadResult> => {
    const record = recordId ? await findDocumentRecord(employeeId, recordId) : null;
    if (!record) throw err('Record no longer exists.', 404);
    const name = await saveEmployeeRecordFile(file, employeeId);
    const saved = await setDocumentRecordFile(employeeId, record.id, name, current);
    if (saved.status !== 'saved') {
        await queueEmployeeRecordFileDeletions(employeeId, [name]);
        throw err(
            saved.status === 'stale' ? 'File was already changed.' : 'Record no longer exists.',
            saved.status === 'stale' ? 409 : 404,
        );
    }
    const { employee, previous } = saved;
    await claimEmployeeRecordUpload(employeeId, name);
    if (previous && previous !== name) await queueEmployeeRecordFileDeletions(employeeId, [previous]);
    await dropCached([EMPLOYEE_DETAIL_KEY(employeeId)]);
    return { name, socketEmployee: shapeSocketEmployee(employee), records: await documentRecordsOf(employeeId) };
};

const removeDocument = async (employeeId: string, name: string): Promise<SocketOnlyResult | null> => {
    const employee = await clearDocumentRecordFile(employeeId, name);
    if (!employee) return null;
    await Promise.all([
        queueEmployeeRecordFileDeletions(employeeId, [name]),
        dropCached([EMPLOYEE_DETAIL_KEY(employeeId)]),
    ]);
    return { socketEmployee: shapeSocketEmployee(employee), records: await documentRecordsOf(employeeId) };
};

export const uploadEmployeeRecordFile = (
    employeeId: string,
    type: EmployeeFileType,
    file: Express.Multer.File,
    current: string | null,
    recordId?: string,
): Promise<FileUploadResult> =>
    type === 'photo' ? uploadPhoto(employeeId, file, current) : uploadDocument(employeeId, recordId, file, current);

export const removeEmployeeRecordFile = (
    employeeId: string,
    type: EmployeeFileType,
    name: string,
): Promise<SocketOnlyResult | null> =>
    type === 'photo' ? removePhoto(employeeId, name) : removeDocument(employeeId, name);
