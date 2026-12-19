import type { Employee, BloodGroup, RecordEntry } from 'providers/EmployeeProvider';
import type { EmployeeFormData } from 'providers/EmployeeProvider';

export function fromFormData(data: EmployeeFormData, id: string): Employee {
    return {
        id,
        name: data.name,
        phone_code: data.phone_code,
        designation: data.designation || undefined,
        department: data.department || undefined,
        avatar_url: data.avatar_url || undefined,
        photo_url: data.photo_url || undefined,
        phone: data.phone,
        permissions: data.permissions,
        gender: data.gender || undefined,
        email: data.email || undefined,
        qualification: data.qualification || undefined,
        birth_date: data.birth_date || undefined,
        blood_group: (data.blood_group || undefined) as BloodGroup | undefined,
        marital_status: data.marital_status || undefined,
        members: data.members,
        addresses: data.addresses,
        accounts: data.accounts,
        records: data.records,
        nationality: data.nationality || undefined,
        religion: data.religion || undefined,
        setting_birthday_wish: data.setting_birthday_wish,
        setting_generate_attendance: data.setting_generate_attendance,
        setting_task_reminders: data.setting_task_reminders,
        is_owner: data.is_owner,
        start_time: data.start_time || undefined,
        working_hours: data.working_hours === '' ? undefined : data.working_hours,
        break_duration: data.break_duration === '' ? undefined : data.break_duration,
    };
}

export function matchSavedRecordIds(submitted: RecordEntry[], saved: RecordEntry[]): Map<number, string> {
    const savedIds = new Set(saved.map((d) => d.id));
    const existingIds = new Set(submitted.filter((d) => d.id).map((d) => d.id));
    const newSavedDocs = saved.filter((d) => d.id && !existingIds.has(d.id));
    const pendingIndexes = submitted
        .map((d, index) => ({ d, index }))
        .filter(({ d }) => !d.id && d.name.trim().length > 0);

    const map = new Map<number, string>();
    submitted.forEach((d, index) => {
        if (d.id && savedIds.has(d.id)) map.set(index, d.id);
    });
    pendingIndexes.forEach(({ index }, position) => {
        const doc = newSavedDocs[position];
        if (doc?.id) map.set(index, doc.id);
    });
    return map;
}

export function toFormData(emp: Employee): Partial<EmployeeFormData> {
    return {
        ...Object.fromEntries(Object.entries(emp).filter(([, v]) => v !== undefined)),
        gender: emp.gender ?? '',
        working_hours: emp.working_hours ?? '',
        break_duration: emp.break_duration ?? '',
    } as Partial<EmployeeFormData>;
}
