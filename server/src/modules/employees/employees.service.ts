import { pinStatus } from 'modules/authenticate/pin/pin.service';
import { buildYearWhere, searchKeywords } from 'util/search.util';
import { WORKSPACE_DOER_SEARCH_REVISION_KEY } from 'modules/chainlists/workspace/workspace.constants';
import { redisRecord } from 'config/redisRecord.config';
import { Prisma, type EmployeeMemberType } from '@prisma/client';
import { MODULES, type AuthUser, type ModuleName } from 'util/types.util';
import { EMPLOYEE_SETTING_TYPE, readSetting } from 'util/types.util';
import { redis, jitter, singleFlight, dropByPattern } from 'config/cache.config';
import { err } from 'util/errors.util';
import { cacheAsideList, EMPTY_PAGE, paginateRows } from 'util/list.util';
import {
    IDS_KEY,
    IDS_PATTERN,
    REGISTRY_EMPLOYEE_KEY,
    EMPLOYEE_KEY,
    DETAIL_KEY,
    REDIS_TTL,
    PAGE_SIZE,
    SEARCH_IDS_KEY,
    SEARCH_ALL_PATTERN,
} from './employees.constants';
import { BROADCAST_PEOPLE_SEARCH_REVISION } from 'modules/broadcasts/broadcasts.constants';
import { invalidateLeaveIds } from 'modules/timetables/leaves/leaves.service';
import { CHECKLIST_PEOPLE_SEARCH_REVISION } from 'modules/checklists/checklists.constants';
import { REMINDER_EMPLOYEES_REVISION } from 'modules/checklists/reminder.constants';
import { invalidateSchedule } from 'util/office.util';
import { invalidateEmployeeSummary } from 'modules/attendance/records/records.service';
import { invalidateLeaderboardEmployees } from 'modules/performance/leaderboard/leaderboard.service';
import { invalidateAnalyze } from 'modules/performance/analyze/analyze.service';
import type { RecordEntry } from './employees.record';
import type { MemberEntry } from './employees.member';
import type { AddressEntry } from './employees.address';
import type { AccountEntry } from './employees.account';
import type { SearchEmployeeRow } from './employees.model';
import type {
    PermissionInput,
    CreateBody,
    UpdateBody,
    CheckBody,
    SearchQuery,
    AttachmentType,
    ShapedEmployee,
    EmployeeListResult,
    CheckResult,
    FileUploadResult,
    SocketOnlyResult,
    EmployeeMutationResult,
} from './employees.types';
import { invalidatePermissions, invalidateUser, revokeAllRefreshTokens } from 'util/token.util';
import {
    queueAvatarDeletion,
    queueEmployeeRecordFileDeletions,
    uploadAvatar,
    saveEmployeeRecordFile,
} from './employees.storage';
import {
    createEmployeeRow,
    deactivateEmployeeRow,
    findAllForList,
    findAvatarUrl,
    findRegistryByIds,
    findByIdsForSearch,
    findConflicts,
    findDetailById,
    findEmployeeRecord,
    findEmployeeRecordsList,
    findForRestoreCheck,
    findForSearch,
    findForUpdateCheck,
    countOtherOwners,
    restoreEmployeeRow,
    updateAvatarNullRow,
    updateAvatarUrlRow,
    updateEmployeeDetail,
    setEmployeeRecordUrl,
    updateNoteRow,
} from './employees.model';
import { shapeEmployee, shapeListEmployee, shapeSocketEmployee, shapeSocketEmployeeWithAvatar } from './employees.view';
import { withLatestEmployeeActivity } from './employees.activity';
import { matchesEmployeePresence, matchesEmployeeSearch, searchesEmployeePresence } from './employees.search';

const buildPermissions = (
    permissions: PermissionInput[] | undefined,
): { name: ModuleName; status: 'READ' | 'WRITE' }[] =>
    (permissions ?? []).map((p) => ({
        name: p.module,
        status: p.type,
    }));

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

const buildRecordsWrite = (entries: RecordEntry[]) => {
    const keepIds = entries.map((e) => e.id).filter((id): id is string => !!id);
    return {
        deleteMany: keepIds.length > 0 ? { id: { notIn: keepIds } } : {},
        upsert: entries.map((e) => ({
            where: { id: e.id ?? '' },
            create: { name: e.name, number: e.number },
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

const throwIfDuplicate = (e: unknown): never => {
    if (e instanceof Prisma.PrismaClientKnownRequestError && e.code === 'P2002') {
        const fields = Array.isArray(e.meta?.target) ? e.meta.target : [];
        const dupErr = Object.assign(new Error('Values already in use.'), {
            code: 409,
            error: { fields },
        });
        throw dupErr;
    }
    throw err;
};

const invalidateIds = () => dropByPattern(IDS_PATTERN);
const invalidateEmployee = (id: string) =>
    Promise.all([redis.del(EMPLOYEE_KEY(id), DETAIL_KEY(id), REGISTRY_EMPLOYEE_KEY(id))]);
const dropSearchCache = async (): Promise<void> => {
    await dropByPattern(SEARCH_ALL_PATTERN);
};

export const readSessionEmployee = async (user: AuthUser) => {
    const { locked_at: _lockedAt, deleted_at: _deletedAt, ...account } = user;
    const [employee] = await withLatestEmployeeActivity([account]);
    return { ...employee!, ...(await pinStatus(account.id)) };
};

export const listEmployees = async (page: number = 1, year?: number) => {
    const { items, pagination } = await cacheAsideList({
        idsKey: IDS_KEY(year),
        itemKey: REGISTRY_EMPLOYEE_KEY,
        page,
        pageSize: PAGE_SIZE,
        ttl: REDIS_TTL,
        rebuild: async () => {
            const rows = await findAllForList(buildYearWhere(year));
            return { ids: rows.map((e) => e.id), rows };
        },
        fetchMissing: findRegistryByIds,
        shape: shapeListEmployee,
    });
    // Presence changes independently of the cached directory fields.
    return { employees: await withLatestEmployeeActivity(items), pagination };
};

export const read = async (id: string): Promise<ShapedEmployee> => {
    const cached = await redisRecord.get(DETAIL_KEY(id));
    if (cached) {
        const [employee] = await withLatestEmployeeActivity([JSON.parse(cached) as ShapedEmployee]);
        return employee!;
    }

    return singleFlight(DETAIL_KEY(id), async () => {
        const employee = await findDetailById(id);
        if (!employee) throw err('Employee could not be found.', 404);

        const shaped = shapeEmployee(employee);
        await redisRecord.set(DETAIL_KEY(id), shaped, jitter(REDIS_TTL));
        return shaped;
    });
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
    }));
    const memberCreates = asList<MemberEntry>(listRaw, 'members', nonEmptyMember);
    const addressCreates = asList<AddressEntry>(listRaw, 'addresses', nonEmptyAddress);
    const accountCreates = asList<AccountEntry>(listRaw, 'accounts', nonEmptyAccount);
    const settingBirthdayWish = (settingRaw.setting_birthday_wish as boolean | undefined) ?? true;
    const settingGenerateAttendance = (settingRaw.setting_generate_attendance as boolean | undefined) ?? false;
    const settingTaskReminders = (settingRaw.setting_task_reminders as boolean | undefined) ?? true;

    const wantsOwner = (settingRaw.is_owner as boolean | undefined) ?? false;
    if (wantsOwner && !actingIsOwner) throw err('Only owners can change ownership.', 403);

    try {
        const employee = await createEmployeeRow({
            ...rest,
            permissions: {
                create: wantsOwner
                    ? MODULES.map((module) => ({ name: module, status: 'WRITE' as const }))
                    : buildPermissions(permissions),
            },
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
            invalidateIds(),
            dropSearchCache(),
            redis.del(REMINDER_EMPLOYEES_REVISION),
            invalidateLeaderboardEmployees(),
        ]);
        return { employee: shapeEmployee(employee), socketEmployee: shapeSocketEmployee(employee) };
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

    if (!exists) throw err('Employee could not be found.', 404);
    if (exists.deleted_at) throw err('Employee account is deactivated.', 409);
    const existingIsOwner = readSetting(exists.settings, EMPLOYEE_SETTING_TYPE.IS_OWNER);

    const { rest: afterLists, raw: listRaw } = splitOffFields(userData, LIST_FIELDS);
    const { rest, raw: settingRaw } = splitOffFields(afterLists, SETTING_FIELDS);

    let nextIsOwner = existingIsOwner;
    if ('is_owner' in settingRaw) {
        nextIsOwner = settingRaw.is_owner as boolean;
        if (nextIsOwner !== existingIsOwner) {
            if (!actingIsOwner) throw err('Only owners can change ownership.', 403);
            if (existingIsOwner && !nextIsOwner) {
                const otherOwners = await countOtherOwners(id);
                if (otherOwners === 0) throw err('Cannot remove last owner.', 403);
            }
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

    const permissionsUpdate = nextIsOwner
        ? { deleteMany: {}, create: MODULES.map((module) => ({ name: module, status: 'WRITE' as const })) }
        : permissions
          ? { deleteMany: {}, create: buildPermissions(permissions) }
          : undefined;

    const recordsTouched = 'records' in listRaw;
    const recordsReplace = asList<RecordEntry>(listRaw, 'records', nonEmptyRecord);
    const keptRecordIds = new Set(recordsReplace.map((e) => e.id).filter((v): v is string => !!v));
    const removedRecordUrls = recordsTouched
        ? (await findEmployeeRecordsList(id))
              .filter((r) => !keptRecordIds.has(r.id))
              .map((r) => r.url)
              .filter((url): url is string => !!url)
        : [];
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
            ...(recordsTouched ? { records: buildRecordsWrite(recordsReplace) } : {}),
            ...(membersTouched ? { members: { deleteMany: {}, create: membersReplace } } : {}),
            ...(addressTouched ? { addresses: { deleteMany: {}, create: addressReplace } } : {}),
            ...(accountTouched ? { accounts: { deleteMany: {}, create: accountReplace } } : {}),
        } as Prisma.EmployeeUncheckedUpdateInput);
        if (removedRecordUrls.length > 0) {
            await queueEmployeeRecordFileDeletions(id, removedRecordUrls);
        }
        await Promise.all([
            invalidateEmployee(id),
            invalidatePermissions(id),
            invalidateUser(id),
            ...(employee.name !== exists.name ||
            employee.designation !== exists.designation ||
            employee.department !== exists.department ||
            employee.phone !== exists.phone ||
            employee.email !== exists.email
                ? [redis.del(BROADCAST_PEOPLE_SEARCH_REVISION)]
                : []),
            invalidateLeaveIds(),
            invalidateSchedule(id),
            redis.del(REMINDER_EMPLOYEES_REVISION),
            dropSearchCache(),
            ...(employee.name !== exists.name ||
            employee.designation !== exists.designation ||
            employee.department !== exists.department
                ? [redis.del(CHECKLIST_PEOPLE_SEARCH_REVISION, WORKSPACE_DOER_SEARCH_REVISION_KEY)]
                : []),
            invalidateEmployeeSummary(id),
            invalidateAnalyze(id),
        ]);
        return { employee: shapeEmployee(employee), socketEmployee: shapeSocketEmployee(employee) };
    } catch (e) {
        return throwIfDuplicate(e);
    }
};

export const deactivateEmployee = async (id: string): Promise<void> => {
    const exists = await findForUpdateCheck(id);

    if (!exists) throw err('Employee could not be found.', 404);
    if (readSetting(exists.settings, EMPLOYEE_SETTING_TYPE.IS_OWNER))
        throw err('Cannot deactivate primary account.', 403);
    if (exists.deleted_at) throw err('Employee is already deactivated.', 409);

    await deactivateEmployeeRow(id);

    await Promise.all([
        invalidateEmployee(id),
        revokeAllRefreshTokens(id),
        invalidateUser(id),
        invalidateSchedule(id),
        redis.del(REMINDER_EMPLOYEES_REVISION, WORKSPACE_DOER_SEARCH_REVISION_KEY),
        invalidateLeaderboardEmployees(),
        dropSearchCache(),
    ]);
};

export const restore = async (id: string): Promise<void> => {
    const exists = await findForRestoreCheck(id);

    if (!exists) throw err('Employee could not be found.', 404);
    if (!exists.deleted_at) throw err('Employee is already active.', 409);

    await restoreEmployeeRow(id);

    await Promise.all([
        invalidateEmployee(id),
        invalidateUser(id),
        dropSearchCache(),
        redis.del(REMINDER_EMPLOYEES_REVISION, WORKSPACE_DOER_SEARCH_REVISION_KEY),
        invalidateLeaderboardEmployees(),
    ]);
};

const invalidateAvatarCaches = (id: string) =>
    Promise.all([
        invalidateEmployee(id),
        invalidateUser(id),
        invalidateLeaveIds(),
        invalidateEmployeeSummary(id),
        invalidateAnalyze(id),
    ]);

const removeAvatar = async (id: string): Promise<SocketOnlyResult['socketEmployee']> => {
    const existing = await findAvatarUrl(id);
    const employee = await updateAvatarNullRow(id);
    if (existing?.avatar_url) await queueAvatarDeletion(id, existing.avatar_url);
    await invalidateAvatarCaches(id);
    return shapeSocketEmployeeWithAvatar(employee);
};

const updateAvatar = async (id: string, file: Express.Multer.File): Promise<FileUploadResult> => {
    const existing = await findAvatarUrl(id);
    const url = await uploadAvatar(file, id);
    const employee = await updateAvatarUrlRow(id, url);
    if (existing?.avatar_url) await queueAvatarDeletion(id, existing.avatar_url);
    await invalidateAvatarCaches(id);
    return { url, socketEmployee: shapeSocketEmployeeWithAvatar(employee) };
};

export const updateEmployeeNote = async (employeeId: string, content: string): Promise<void> => {
    await updateNoteRow(employeeId, content);
    await invalidateUser(employeeId);
};

const CHECKABLE_FIELDS = ['phone', 'email'] as const;

export const checkEmployee = async (fields: CheckBody, excludeId: string | null): Promise<CheckResult> => {
    const toCheck = CHECKABLE_FIELDS.filter((f) => {
        const v = fields[f];
        return v && typeof v === 'string' && v.trim();
    });

    if (toCheck.length === 0) return { conflicts: [] };

    const found = await findConflicts(
        {
            OR: toCheck.map((f) => ({ [f]: fields[f]!.trim() })),
            ...(excludeId ? { id: { not: excludeId } } : {}),
        },
        Object.fromEntries(toCheck.map((f) => [f, true])) as Prisma.EmployeeSelect,
    );

    const conflicts: string[] = toCheck.filter((f) => found.some((e) => e[f] === fields[f]!.trim()));

    return { conflicts };
};

export const uploadEmployeeRecordFile = async (
    employeeId: string,
    recordId: string,
    file: Express.Multer.File,
): Promise<FileUploadResult> => {
    const record = await findEmployeeRecord(employeeId, recordId);
    if (!record) throw err('Record could not be found.', 404);
    const url = await saveEmployeeRecordFile(file, employeeId);
    const employee = await setEmployeeRecordUrl(employeeId, recordId, url);
    if (record.url) await queueEmployeeRecordFileDeletions(employeeId, [record.url]);
    await redis.del(DETAIL_KEY(employeeId));
    return { url, socketEmployee: shapeSocketEmployee(employee) };
};

export const removeEmployeeRecordFile = async (employeeId: string, recordId: string): Promise<SocketOnlyResult> => {
    const record = await findEmployeeRecord(employeeId, recordId);
    if (!record) throw err('Record could not be found.', 404);
    const employee = await setEmployeeRecordUrl(employeeId, recordId, null);
    if (record.url) await queueEmployeeRecordFileDeletions(employeeId, [record.url]);
    await redis.del(DETAIL_KEY(employeeId));
    return { socketEmployee: shapeSocketEmployee(employee) };
};

export const uploadEmployeeAttachment = async (
    id: string,
    file: Express.Multer.File,
    _type: AttachmentType,
): Promise<FileUploadResult> => updateAvatar(id, file);

export const removeEmployeeAttachment = async (id: string, _type: AttachmentType): Promise<SocketOnlyResult> => ({
    socketEmployee: await removeAvatar(id),
});

const shapeSearchEmployee = ({ birth_date, marital_status, religion, nationality, ...employee }: SearchEmployeeRow) =>
    shapeListEmployee(employee);

export const searchEmployees = async (
    q: string,
    page: SearchQuery['page'] = 1,
    status: SearchQuery['status'] = 'active',
    order: SearchQuery['order'] = 'NEWEST',
): Promise<EmployeeListResult> => {
    const terms = searchKeywords(q);
    if (!terms.length) return { employees: [], pagination: EMPTY_PAGE };

    const where: Prisma.EmployeeWhereInput = {};
    if (status === 'active') where.deleted_at = null;
    else if (status === 'deleted') where.deleted_at = { not: null };

    let candidates: Promise<SearchEmployeeRow[]> | undefined;
    const load = (keywords: readonly string[] | null, currentPage: number, pageSize: number) =>
        cacheAsideList({
            idsKey: SEARCH_IDS_KEY(JSON.stringify(keywords), status, order),
            itemKey: EMPLOYEE_KEY,
            page: currentPage,
            pageSize,
            ttl: REDIS_TTL,
            rebuild: async () => {
                const all = await (candidates ??= findForSearch(where, order));
                const rows = keywords ? all.filter((employee) => matchesEmployeeSearch(employee, keywords)) : all;
                return { ids: rows.map(({ id }) => id), rows };
            },
            fetchMissing: findByIdsForSearch,
            shape: shapeSearchEmployee,
        });

    if (!searchesEmployeePresence(terms)) {
        const { items, pagination } = await load(terms, page, PAGE_SIZE);
        return { employees: await withLatestEmployeeActivity(items), pagination };
    }

    // Keep the static matches cached and evaluate expiring presence against the current snapshots.
    const [staticMatches, directory] = await Promise.all([
        load(terms, 1, Number.MAX_SAFE_INTEGER),
        load(null, 1, Number.MAX_SAFE_INTEGER),
    ]);
    const staticIds = new Set(staticMatches.items.map(({ id }) => id));
    const employees = await withLatestEmployeeActivity(directory.items);
    const filtered = employees.filter(
        ({ id, activity }) => staticIds.has(id) || matchesEmployeePresence(terms, activity.status),
    );
    const currentPage = paginateRows(filtered, page, (employee) => employee);
    return { employees: currentPage.items, pagination: currentPage.pagination };
};
