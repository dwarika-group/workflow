import { employeeAvatarUrl, employeeFileName, employeePhotoUrl, employeeRecordUrl } from 'utils/attachmentUrl';
import type {
    Employee,
    Gender,
    Qualification,
    BloodGroup,
    MaritalStatus,
    Nationality,
    Religion,
    MemberType,
    AddressType,
    AccountType,
    EmployeeFormData,
    ServerFieldErrors,
} from 'providers/EmployeeProvider/EmployeeProvider.types';
import type { SocketEmployee } from 'services/socketClient';
import type { PaginationMeta } from 'utils/pagination';
import type { EmployeeActivity } from 'providers/EmployeeProvider/employeePresence';
import { mapPermissions } from 'providers/AuthProvider';
import type { StorageSummary } from 'providers/AuthProvider';
import {
    api,
    apiCall,
    apiUpload,
    endpointPath,
    ApiEndpoint,
    ApiError,
    ServerValidationError,
    throwOnFailure,
    writeResult,
    toQueryString,
} from 'services/apiClient';

export { ServerValidationError };

export class DuplicateFieldError extends ApiError {
    readonly fields: (keyof EmployeeFormData)[];
    constructor(fields: (keyof EmployeeFormData)[]) {
        super('Values already in use.');
        this.name = 'DuplicateFieldError';
        this.fields = fields;
    }
}

const LAST_OWNER_MESSAGE = 'At least one system owner must remain in the app';

const FORM_FIELD_LABELS: Partial<Record<keyof EmployeeFormData, string>> = {
    phone: 'phone number',
    email: 'email address',
};

function parseDuplicateFields(res: { httpStatus?: number; error?: unknown }): (keyof EmployeeFormData)[] | null {
    if (res.httpStatus !== 409) return null;
    const error = res.error as { fields?: string[] } | null;
    if (!Array.isArray(error?.fields)) return null;
    return error.fields.filter((f): f is keyof EmployeeFormData => f in FORM_FIELD_LABELS);
}

export type CreateEmployeePayload = Omit<Employee, 'id' | 'is_deleted'>;
export type UpdateEmployeePayload = Omit<Employee, 'is_deleted'>;

export interface DeleteEmployeePayload {
    id: string;
}
export interface RestoreEmployeePayload {
    id: string;
}

export interface ServerListItem {
    created_at?: string;
    birth_date?: string | null;
    nationality?: Nationality | null;
    religion?: Religion | null;
    marital_status?: MaritalStatus | null;
    id: string;
    is_owner: boolean;
    is_deleted: boolean;
    name: string;
    phone_code: string;
    phone: string;
    gender: Gender;
    designation: string;
    department: string;
    avatar?: string | null;
    photo?: string | null;
    activity: EmployeeActivity;
    start_time: string;
    working_hours: number;
    break_duration: number;
    qualification: Qualification | null;
    blood_group: BloodGroup;
    email: string;
    permissions: Array<{ module: string; status: 'READ' | 'WRITE'; amount?: number }>;
}

interface ServerMember {
    type: MemberType;
    name: string;
    phone_code: string | null;
    phone: string | null;
    email: string | null;
    gender: Gender;
    blood_group: BloodGroup | null;
    qualification: Qualification | null;
    nationality: Nationality | null;
    religion: Religion | null;
    birth_date: string | null;
    anniversary_date: string | null;
}

interface ServerAddress {
    type: AddressType;
    address: string;
}

interface ServerAccount {
    account_type: AccountType;
    account_name: string | null;
    bank_name: string | null;
    account_no: string | null;
    ifsc_no: string | null;
    branch_name: string | null;
    branch_city: string | null;
}

interface ServerRecord {
    id: string;
    name: string;
    number: string;
    url: string | null;
}

interface ServerDetailItem extends ServerListItem {
    birth_date: string | null;
    marital_status: MaritalStatus | null;
    members: ServerMember[];
    addresses: ServerAddress[];
    accounts: ServerAccount[];
    records: ServerRecord[];
    nationality: Nationality | null;
    religion: Religion | null;
    setting_birthday_wish: boolean;
    setting_generate_attendance: boolean;
    setting_task_reminders?: boolean;
    storage?: StorageSummary;
}

function mapMember(m: ServerMember): NonNullable<Employee['members']>[number] {
    return {
        type: m.type,
        name: m.name,
        phone_code: m.phone_code ?? '',
        phone: m.phone ?? '',
        email: m.email ?? '',
        gender: m.gender,
        blood_group: m.blood_group ?? '',
        qualification: m.qualification ?? '',
        nationality: m.nationality ?? '',
        religion: m.religion ?? '',
        birth_date: m.birth_date ?? '',
        anniversary_date: m.anniversary_date ?? '',
    };
}

function mapAddress(a: ServerAddress): NonNullable<Employee['addresses']>[number] {
    return { type: a.type, address: a.address };
}

const NEW_FILE = 'new';

function mapRecord(employeeId: string, d: ServerRecord): NonNullable<Employee['records']>[number] {
    return { id: d.id, name: d.name, number: d.number, url: employeeRecordUrl(employeeId, d.url) };
}

export const mapEmployeeRecords = (employeeId: string, records: ServerRecord[]): NonNullable<Employee['records']> =>
    records.map((record) => mapRecord(employeeId, record));

function mapAccount(a: ServerAccount): NonNullable<Employee['accounts']>[number] {
    return {
        account_type: a.account_type,
        account_name: a.account_name ?? '',
        bank_name: a.bank_name ?? '',
        account_no: a.account_no ?? '',
        ifsc_no: a.ifsc_no ?? '',
        branch_name: a.branch_name ?? '',
        branch_city: a.branch_city ?? '',
    };
}

export function fromSocketEmployee(emp: SocketEmployee): Employee {
    return {
        id: emp.id,
        ...(emp.created_at ? { registered_on: emp.created_at } : {}),
        is_owner: emp.is_owner ?? false,
        is_deleted: emp.is_deleted ?? false,
        name: emp.name ?? '',
        phone_code: emp.phone_code ?? '',
        phone: emp.phone,
        gender: emp.gender as Gender,
        blood_group: emp.blood_group as BloodGroup,
        designation: emp.designation || undefined,
        department: emp.department || undefined,
        avatar_url: emp.avatar === null ? '' : employeeAvatarUrl(emp.id, emp.avatar),
        photo_url: emp.photo === null ? '' : employeePhotoUrl(emp.id, emp.photo),
        activity: emp.activity,
        permissions: mapPermissions(emp.permissions ?? []),
        email: emp.email ?? undefined,
        start_time: emp.start_time ?? '',
        working_hours: emp.working_hours ?? 9,
        break_duration: emp.break_duration ?? 60,
        qualification: (emp.qualification as Qualification) ?? undefined,
    };
}

function fromServer(row: ServerDetailItem): Employee & { is_detailed: true };
function fromServer(row: ServerListItem): Employee;
function fromServer(row: ServerListItem | ServerDetailItem): Employee {
    const isDetail = 'records' in row;
    const detail = row as ServerDetailItem;

    return {
        id: row.id,
        is_owner: row.is_owner ?? false,
        is_deleted: row.is_deleted ?? false,
        name: row.name ?? '',
        phone_code: row.phone_code,
        phone: row.phone,
        gender: row.gender,
        designation: row.designation || undefined,
        department: row.department || undefined,
        avatar_url: employeeAvatarUrl(row.id, row.avatar),
        photo_url: employeePhotoUrl(row.id, row.photo),
        activity: row.activity,
        ...(row.created_at ? { registered_on: row.created_at } : {}),
        birth_date: row.birth_date ?? undefined,
        nationality: row.nationality ?? undefined,
        religion: row.religion ?? undefined,
        marital_status: row.marital_status ?? undefined,
        start_time: row.start_time ?? '',
        working_hours: row.working_hours ?? 9,
        break_duration: row.break_duration ?? 60,
        qualification: row.qualification ?? undefined,
        blood_group: row.blood_group,
        email: row.email,
        permissions: mapPermissions(row.permissions ?? []),
        ...(isDetail && {
            is_detailed: true as const,
            members: detail.members.map(mapMember),
            addresses: detail.addresses.map(mapAddress),
            accounts: detail.accounts.map(mapAccount),
            records: detail.records.map((record) => mapRecord(row.id, record)),
            setting_birthday_wish: detail.setting_birthday_wish,
            setting_generate_attendance: detail.setting_generate_attendance,
            setting_task_reminders: detail.setting_task_reminders ?? true,
            ...(detail.storage ? { storage: detail.storage } : {}),
        }),
    };
}

function toServer(emp: CreateEmployeePayload | UpdateEmployeePayload) {
    return {
        name: emp.name,
        phone_code: emp.phone_code,
        phone: emp.phone,
        gender: emp.gender ?? 'OTHER',
        designation: emp.designation ?? '',
        department: emp.department ?? '',
        email: emp.email ?? null,
        qualification: emp.qualification ?? null,
        birth_date: emp.birth_date ?? null,
        blood_group: emp.blood_group ?? null,
        marital_status: emp.marital_status ?? null,
        members: (emp.members ?? []).filter(
            (m) => m.type || m.name.trim() || m.phone.trim() || m.email.trim() || m.gender || m.birth_date.trim(),
        ),
        addresses: (emp.addresses ?? []).filter((a) => a.address.trim()),
        nationality: emp.nationality ?? null,
        religion: emp.religion ?? null,
        setting_birthday_wish: emp.setting_birthday_wish ?? true,
        setting_generate_attendance: emp.setting_generate_attendance ?? false,
        setting_task_reminders: emp.setting_task_reminders ?? true,
        is_owner: emp.is_owner ?? false,
        records: (emp.records ?? [])
            .filter((d) => d.name.trim() || d.number.trim())
            .map((d) => ({ id: d.id, name: d.name, number: d.number })),
        accounts: (emp.accounts ?? []).filter(
            (a) =>
                a.account_type ||
                a.account_name.trim() ||
                a.bank_name.trim() ||
                a.account_no.trim() ||
                a.ifsc_no.trim() ||
                a.branch_name.trim() ||
                a.branch_city.trim(),
        ),
        start_time: emp.start_time ?? '',
        working_hours: (emp.working_hours as number) || 9,
        break_duration: (emp.break_duration as number) || 0,
        permissions: emp.permissions.map((p) => ({
            module: p.module,
            type: p.module === 'STORAGE' ? 'WRITE' : p.type,
            ...(p.module === 'STORAGE' && p.amount !== undefined ? { amount: p.amount } : {}),
        })),
    };
}

async function removeRecordFile(id: string, type: 'photo' | 'document', filename: string): Promise<null | undefined> {
    const res = await apiCall(ApiEndpoint.employee.removeRecordFile, {
        params: { id, type, filename },
        queueOnOffline: true,
        optimisticIds: [id],
    });
    return writeResult(res, 'Failed to remove file') === undefined ? undefined : null;
}

interface ListPage {
    employees: ServerListItem[];
    pagination: PaginationMeta;
}

export const EmployeeService = {
    async getList(year?: number | 'Throughout'): Promise<Employee[]> {
        let page = 1;
        const all: Employee[] = [];
        while (true) {
            const params = toQueryString({ year, page });
            const res = await api.get<ListPage>(`${endpointPath(ApiEndpoint.employee.getList)}?${params}`);
            if (!res.success || !res.data) throwOnFailure(res, 'Failed to load employees');
            for (const e of res.data.employees) all.push(fromServer(e as ServerListItem));
            if (!res.data.pagination.has_next) break;
            page++;
        }
        return all;
    },

    async getEmployee(id: string, passive = false): Promise<Employee> {
        const res = passive
            ? await api.get<ServerDetailItem>(endpointPath(ApiEndpoint.employee.getEmployee, { id }), true, {
                  'X-Activity': 'passive',
              })
            : await apiCall<ServerDetailItem>(ApiEndpoint.employee.getEmployee, { params: { id } });
        if (!res.success || !res.data) throwOnFailure(res, 'Failed to load employee');
        return fromServer(res.data);
    },

    async createEmployee(
        payload: CreateEmployeePayload,
        tempId: string,
        queueOnOffline = true,
    ): Promise<(Employee & { is_detailed: true }) | null | undefined> {
        const res = await apiCall<ServerDetailItem>(ApiEndpoint.employee.create, {
            body: toServer(payload),
            queueOnOffline,
            optimisticIds: [tempId],
        });
        const dupes = parseDuplicateFields(res);
        if (dupes?.length) throw new DuplicateFieldError(dupes);
        const created = writeResult(res, 'Failed to create employee');
        return created ? fromServer(created) : created;
    },

    async updateEmployee(
        payload: UpdateEmployeePayload,
    ): Promise<(Employee & { is_detailed: true }) | null | undefined> {
        const res = await apiCall<ServerDetailItem>(ApiEndpoint.employee.update, {
            body: toServer(payload),
            params: { id: payload.id },
            queueOnOffline: true,
            optimisticIds: [payload.id],
        });
        const dupes = parseDuplicateFields(res);
        if (dupes?.length) throw new DuplicateFieldError(dupes);
        const updated = writeResult(res, 'Failed to update employee');
        return updated ? fromServer(updated) : updated;
    },

    async deleteEmployee({ id }: DeleteEmployeePayload): Promise<null | undefined> {
        const res = await apiCall(ApiEndpoint.employee.deactivate, {
            params: { id },
            queueOnOffline: true,
            optimisticIds: [id],
        });
        return writeResult(res, 'Failed to deactivate employee') === undefined ? undefined : null;
    },

    async restoreEmployee({
        id,
    }: RestoreEmployeePayload): Promise<(Employee & { is_detailed: true }) | null | undefined> {
        const res = await apiCall<ServerDetailItem>(ApiEndpoint.employee.reactivate, {
            body: {},
            params: { id },
            queueOnOffline: true,
            optimisticIds: [id],
        });
        const restored = writeResult(res, 'Failed to reactivate employee');
        return restored ? fromServer(restored) : restored;
    },

    async uploadEmployeePhoto(id: string, file: File, currentUrl: string | undefined): Promise<string | null> {
        const form = new FormData();
        form.append('file', file);
        const res = await apiUpload<{ name: string }>(ApiEndpoint.employee.uploadRecordFile, form, {
            id,
            type: 'photo',
            filename: employeeFileName(currentUrl) ?? NEW_FILE,
        });
        const uploaded = writeResult(res, 'Failed to upload file');
        return uploaded?.name ? employeeAvatarUrl(id, uploaded.name)! : null;
    },

    async removeEmployeePhoto(id: string, avatarUrl: string | undefined): Promise<null | undefined> {
        const filename = employeeFileName(avatarUrl);
        if (!filename) throw new Error('Photo could not be found.');
        return removeRecordFile(id, 'photo', filename);
    },

    async uploadEmployeeRecordFile(
        id: string,
        recordId: string,
        file: File,
        currentUrl: string | undefined,
    ): Promise<string | null> {
        const form = new FormData();
        form.append('record_id', recordId);
        form.append('file', file);
        const res = await apiUpload<{ name: string }>(ApiEndpoint.employee.uploadRecordFile, form, {
            id,
            type: 'document',
            filename: employeeFileName(currentUrl) ?? NEW_FILE,
        });
        const uploaded = writeResult(res, 'Failed to upload file');
        return uploaded?.name ? employeeRecordUrl(id, uploaded.name)! : null;
    },

    async removeEmployeeRecordFile(id: string, recordUrl: string | undefined): Promise<null | undefined> {
        const filename = employeeFileName(recordUrl);
        if (!filename) throw new Error('File could not be found.');
        return removeRecordFile(id, 'document', filename);
    },

    async checkOwnerRemoval(employeeId: string): Promise<string | null> {
        const res = await apiCall<{ conflicts: string[] }>(ApiEndpoint.employee.checkUnique, {
            body: { is_owner: false, exclude_id: employeeId },
        });
        return res.success && res.data?.conflicts.includes('is_owner') ? LAST_OWNER_MESSAGE : null;
    },

    async checkUnique(form: EmployeeFormData, excludeId?: string): Promise<ServerFieldErrors> {
        const body: Record<string, string | boolean | null> = {
            phone: form.phone || null,
            email: form.email || null,
        };
        if (excludeId) {
            body.exclude_id = excludeId;
            body.is_owner = form.is_owner;
        }

        const res = await apiCall<{ conflicts: string[] }>(ApiEndpoint.employee.checkUnique, { body });
        if (!res.success || !res.data) return {};

        const errors: ServerFieldErrors = {};
        for (const f of res.data.conflicts) {
            const key = f as keyof EmployeeFormData;
            if (key === 'is_owner') {
                errors.is_owner = LAST_OWNER_MESSAGE;
                continue;
            }
            const label = FORM_FIELD_LABELS[key];
            if (label) errors[key] = `This ${label} cannot be used.`;
        }
        return errors;
    },
};
