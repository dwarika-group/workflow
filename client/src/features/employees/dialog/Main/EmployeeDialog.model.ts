import { STORAGE_GB, normalizeStorageAmount, storageAmountOptions } from '@shared/storage-limits';
import type { SettingDef } from 'components';
import type { Permission } from 'providers/AuthProvider';
import type {
    Religion,
    EmployeeFormData,
    MemberEntry,
    AddressEntry,
    AccountEntry,
    RecordEntry,
} from 'providers/EmployeeProvider';
import { RELIGIONS } from 'providers/EmployeeProvider';
import { fetchProtectedBlob } from 'hooks/useProtectedFile';
import { PERMISSIONS } from 'providers/AuthProvider';
import type { TabId } from './EmployeeDialog.types';

export const MODULE_ORDER = PERMISSIONS.map((m) => m.id as Permission['module']);

export const storageMaxGb = (max: number | undefined): number => Math.floor((max ?? 0) / STORAGE_GB);

export const storageAmountChoices = (maxGb: number) =>
    storageAmountOptions(maxGb).map((value) => ({ value, label: `${value} GB` }));

export const STORAGE_DEFAULT_AMOUNT = storageAmountOptions(0)[0]!;

export const ownerPermissions = (maxGb: number, current: Permission[]): Permission[] => {
    const amount = normalizeStorageAmount(
        current.find((p) => p.module === 'STORAGE')?.amount ?? STORAGE_DEFAULT_AMOUNT,
        maxGb,
    );
    return MODULE_ORDER.map((module) =>
        module === 'STORAGE' ? { module, type: 'WRITE' as const, amount } : { module, type: 'WRITE' as const },
    );
};

export const storagePermission = (maxGb: number, amount?: number): Permission => ({
    module: 'STORAGE',
    type: 'WRITE',
    amount: normalizeStorageAmount(amount ?? STORAGE_DEFAULT_AMOUNT, maxGb),
});

export const normalizePermissionAmounts = (permissions: Permission[], maxGb: number): Permission[] =>
    permissions.map((p) => (p.module === 'STORAGE' ? storagePermission(maxGb, p.amount) : p));

export const recordPreviewKey = (recordId: string): string => `employee-record:${recordId}`;

export const MIN_NAME_CHARS = 1;

export const RECORD_LIST_MAX_HEIGHT = 235;
export const MAX_RECORDS = 100;
export const ACCOUNT_LIST_MAX_HEIGHT = 284;
export const MAX_ACCOUNTS = 10;
export const MEMBER_LIST_MAX_HEIGHT = 352;
export const MAX_MEMBERS = 10;
export const ADDRESS_LIST_MAX_HEIGHT = 235;
export const MAX_ADDRESSES = 10;

export const EMPLOYEE_SETTINGS = [
    {
        key: 'systemOwner',
        name: 'System Owner',
        description: 'Grant full write access to every module in the app',
    },
    {
        key: 'generateAttendance',
        name: 'Generate Attendance',
        description: 'Auto-generate daily attendance from system activity',
    },
    {
        key: 'birthdayWish',
        name: 'Birthday Wish',
        description: 'Send a birthday greeting email on their birthday',
    },
    {
        key: 'taskReminders',
        name: 'Task Reminders',
        description: 'Send task reminders and assignment alerts',
    },
] as const satisfies readonly SettingDef[];

export type EmployeeSettingKey = (typeof EMPLOYEE_SETTINGS)[number]['key'];

export const TABS: { id: TabId; label: string }[] = [
    { id: 'general', label: 'General' },
    { id: 'id-card', label: 'ID Card' },
    { id: 'records', label: 'Records' },
    { id: 'account', label: 'Account' },
    { id: 'members', label: 'Members' },
    { id: 'address', label: 'Address' },
];

const FIELD_TAB_MAP: Record<string, TabId> = {
    is_owner: 'general',
    name: 'general',
    phone: 'general',
    gender: 'general',
    blood_group: 'general',
    designation: 'general',
    department: 'general',
    qualification: 'general',
    start_time: 'general',
    working_hours: 'general',
    break_duration: 'general',
    email: 'general',
    marital_status: 'general',
    nationality: 'general',
    religion: 'general',
    birth_date: 'general',
};

const FIELD_SCROLL_ORDER = [
    'name',
    'phone',
    'gender',
    'blood_group',
    'qualification',
    'designation',
    'department',
    'start_time',
    'working_hours',
    'break_duration',
    'email',
    'marital_status',
    'nationality',
    'religion',
    'birth_date',
    'is_owner',
] as const;

const ARRAY_FIELD_TAB: Record<string, TabId> = {
    records: 'records',
    accounts: 'account',
    members: 'members',
    addresses: 'address',
};

export interface ParsedServerErrors {
    general: Partial<Record<string, string>>;
    rows: Partial<Record<TabId, Record<number, Record<string, string>>>>;
    firstTab: TabId | null;
}

export function parseServerFieldErrors(errors: Record<string, string[]> | undefined | null): ParsedServerErrors {
    const general: Partial<Record<string, string>> = {};
    const rows: Partial<Record<TabId, Record<number, Record<string, string>>>> = {};
    let firstTab: TabId | null = null;

    for (const [path, messages] of Object.entries(errors ?? {})) {
        const message = messages[0];
        if (!message) continue;
        const [first, second, ...rest] = path.split('.');
        if (!first) continue;

        const arrayTab = ARRAY_FIELD_TAB[first];
        if (arrayTab && second !== undefined && /^\d+$/.test(second)) {
            const index = Number(second);
            const field = rest.join('.') || first;
            ((rows[arrayTab] ??= {})[index] ??= {})[field] = message;
            firstTab ??= arrayTab;
        } else if (first in FIELD_TAB_MAP) {
            general[first] = message;
            firstTab ??= FIELD_TAB_MAP[first]!;
        }
    }

    return { general, rows, firstTab };
}

const EMAIL_REGEX = /^(?!\.)(?!.*\.\.)([A-Za-z0-9_'+\-.]*)[A-Za-z0-9_+-]@([A-Za-z0-9][A-Za-z0-9-]*\.)+[A-Za-z]{2,}$/;

export function computeFormErrors(form: EmployeeFormData) {
    return {
        name: form.name.trim().length < MIN_NAME_CHARS,
        phone: !/^\d{4,15}$/.test(form.phone.trim()) || !form.phone_code.trim(),
        gender: !form.gender,
        blood_group: !form.blood_group,
        designation: form.designation.trim().length < MIN_NAME_CHARS,
        department: form.department.trim().length < MIN_NAME_CHARS,
        qualification: !form.qualification,
        start_time: !form.start_time,
        working_hours: form.working_hours === '',
        break_duration: form.break_duration === '',
        email: !EMAIL_REGEX.test(form.email.trim()),
    };
}

export function recordsIncomplete(records: RecordEntry[]): boolean {
    return records.some((d) => !!d.name.trim() !== !!d.number.trim());
}

const accountFieldsFilled = (a: AccountEntry): boolean[] =>
    [a.account_type, a.account_name, a.bank_name, a.account_no, a.ifsc_no, a.branch_name, a.branch_city].map(
        (v) => !!v.trim(),
    );

export function accountIsComplete(a: AccountEntry): boolean {
    return accountFieldsFilled(a).every(Boolean);
}

export function accountIsBlank(a: AccountEntry): boolean {
    return accountFieldsFilled(a).every((v) => !v);
}

export function accountsIncomplete(accounts: AccountEntry[]): boolean {
    return accounts.some((a) => !accountIsBlank(a) && !accountIsComplete(a));
}

const MEMBER_PHONE_REGEX = /^\d{4,15}$/;

const memberFieldsFilled = (f: MemberEntry): boolean[] =>
    [
        f.type,
        f.name,
        f.phone_code,
        f.phone,
        f.email,
        f.gender,
        f.blood_group,
        f.qualification,
        f.nationality,
        f.religion,
        f.birth_date,
        ...(f.type === 'SPOUSE' ? [f.anniversary_date] : []),
    ].map((v) => !!v.trim());

export function memberPhoneInvalid(f: MemberEntry): boolean {
    return !!f.phone.trim() && !MEMBER_PHONE_REGEX.test(f.phone.trim());
}

export function memberEmailInvalid(f: MemberEntry): boolean {
    return !!f.email.trim() && !EMAIL_REGEX.test(f.email.trim());
}

const memberTouchedFields = (f: MemberEntry): boolean[] =>
    [
        f.type,
        f.name,
        f.phone,
        f.email,
        f.gender,
        f.blood_group,
        f.qualification,
        f.nationality,
        f.religion,
        f.birth_date,
        ...(f.type === 'SPOUSE' ? [f.anniversary_date] : []),
    ].map((v) => !!v.trim());

export function memberIsComplete(f: MemberEntry): boolean {
    return memberFieldsFilled(f).every(Boolean) && !memberPhoneInvalid(f) && !memberEmailInvalid(f);
}

export function memberIsBlank(f: MemberEntry): boolean {
    return memberTouchedFields(f).every((v) => !v);
}

export function membersIncomplete(members: MemberEntry[]): boolean {
    return members.some((f) => !memberIsBlank(f) && !memberIsComplete(f));
}

const addressFieldsFilled = (a: AddressEntry): boolean[] => [a.type, a.address].map((v) => !!v.trim());

export function addressIsComplete(a: AddressEntry): boolean {
    return addressFieldsFilled(a).every(Boolean);
}

export function addressIsBlank(a: AddressEntry): boolean {
    return !a.address.trim();
}

export function addressesIncomplete(addresses: AddressEntry[]): boolean {
    return addresses.some((a) => !addressIsBlank(a) && !addressIsComplete(a));
}

export function canShowIdCard(form: EmployeeFormData): boolean {
    return (
        !!form.phone.trim() &&
        !!form.email.trim() &&
        !!form.blood_group &&
        !!form.name.trim() &&
        !!form.designation.trim() &&
        !!form.photo_url
    );
}

export function firstErrorTab(errs: Record<string, boolean>, dups: Record<string, string | undefined>): TabId | null {
    for (const field of FIELD_SCROLL_ORDER) {
        if (errs[field] || dups[field]) return FIELD_TAB_MAP[field] ?? 'general';
    }
    return null;
}

export function scrollToFirstError(errs: Record<string, boolean>, dups: Record<string, string | undefined>) {
    for (const field of FIELD_SCROLL_ORDER) {
        if (errs[field] || dups[field]) {
            document.querySelector(`[data-field="${field}"]`)?.scrollIntoView({ block: 'center', behavior: 'smooth' });
            return;
        }
    }
}

let montserratReady: Promise<void> | null = null;
export const loadMontserrat = () => {
    if (!montserratReady) {
        montserratReady = Promise.all([
            document.fonts.load(`bold ${ID_CARD.FONT_NAME}px Montserrat`),
            document.fonts.load(`bold ${ID_CARD.FONT_DESIGNATION}px Montserrat`),
            document.fonts.load(`bold ${ID_CARD.FONT_ROW}px Montserrat`),
            document.fonts.load(`${ID_CARD.FONT_ROW}px Montserrat`),
        ]).then(() => undefined);
    }
    return montserratReady;
};

let idCardBgCanvas: HTMLCanvasElement | null = null;
export const getIdCardBackground = async (loadImage: (src: string) => Promise<HTMLImageElement>) => {
    if (idCardBgCanvas) return idCardBgCanvas;
    const canvas = document.createElement('canvas');
    canvas.width = ID_CARD.BG_W;
    canvas.height = ID_CARD.BG_H;
    const ctx = canvas.getContext('2d')!;
    const url = new URL('../../assets/id_card.png', import.meta.url).href;
    const img = await loadImage(url);
    ctx.drawImage(img, 0, 0, ID_CARD.BG_W, ID_CARD.BG_H);
    idCardBgCanvas = canvas;
    return canvas;
};

type IdCardForm = Pick<EmployeeFormData, 'name' | 'designation' | 'phone' | 'email' | 'blood_group'>;

export const renderIdCard = async (form: IdCardForm, photoUrl: string, ownerId?: string | null): Promise<Blob> => {
    const loadImage = (src: string) =>
        new Promise<HTMLImageElement>((resolve, reject) => {
            const img = new Image();
            img.onload = () => resolve(img);
            img.onerror = reject;
            img.src = src;
        });

    const [bgCanvas] = await Promise.all([getIdCardBackground(loadImage), loadMontserrat()]);

    const loadPhoto = async () => {
        if (photoUrl.startsWith('blob:')) return loadImage(photoUrl);
        const blob = await fetchProtectedBlob(photoUrl, ownerId);
        if (!blob) throw new Error('Failed to load photo.');
        const url = URL.createObjectURL(blob);
        try {
            return await loadImage(url);
        } finally {
            URL.revokeObjectURL(url);
        }
    };
    const photo = await loadPhoto();

    const canvas = document.createElement('canvas');
    canvas.width = ID_CARD.BG_W;
    canvas.height = ID_CARD.BG_H;
    const ctx = canvas.getContext('2d')!;

    ctx.drawImage(bgCanvas, 0, 0);

    ctx.save();
    ctx.beginPath();
    ctx.arc(ID_CARD.AVATAR_CX, ID_CARD.AVATAR_CY, ID_CARD.AVATAR_R, 0, Math.PI * 2);
    ctx.clip();
    const sw = photo.naturalWidth;
    const sh = photo.naturalHeight;
    const srcSize = Math.min(sw, sh);
    const sx = (sw - srcSize) / 2;
    const sy = (sh - srcSize) / 2;
    ctx.drawImage(
        photo,
        sx,
        sy,
        srcSize,
        srcSize,
        ID_CARD.AVATAR_X,
        ID_CARD.AVATAR_Y,
        ID_CARD.AVATAR_D,
        ID_CARD.AVATAR_D,
    );
    ctx.restore();

    const CX = ID_CARD.BOX_X + ID_CARD.BOX_W / 2;

    ctx.textBaseline = 'alphabetic';

    ctx.textAlign = 'center';
    ctx.fillStyle = ID_CARD.NAME_COLOR;
    ctx.font = `bold ${ID_CARD.FONT_NAME}px Montserrat`;
    ctx.fillText(form.name, CX, ID_CARD.BOX_Y + 58);

    ctx.fillStyle = '#111111';
    ctx.font = `bold ${ID_CARD.FONT_DESIGNATION}px Montserrat`;
    ctx.fillText(form.designation || '—', CX, ID_CARD.BOX_Y + 105);

    ctx.textAlign = 'left';
    const lx = ID_CARD.BOX_X + 30;
    const colonX = lx + 210;

    const drawRow = (label: string, value: string, y: number) => {
        ctx.font = `bold ${ID_CARD.FONT_ROW}px Montserrat`;
        ctx.fillStyle = '#111111';
        ctx.fillText(label, lx, y);
        ctx.fillText(`: ${value || '—'}`, colonX, y);
    };

    const bgLabel = form.blood_group
        ? (BLOOD_GROUP_OPTIONS.find((o) => o.value === form.blood_group)?.label ?? '—')
        : '—';
    drawRow('CONTACT', form.phone, ID_CARD.BOX_Y + 155);
    drawRow('E-MAIL', form.email, ID_CARD.BOX_Y + 197);
    drawRow('BLOOD GROUP', bgLabel, ID_CARD.BOX_Y + 239);

    return new Promise<Blob>((resolve, reject) => {
        canvas.toBlob((blob) => {
            if (blob) resolve(blob);
            else reject(new Error('Failed to render ID card.'));
        });
    });
};

export const newRecord = (): RecordEntry => ({ name: '', number: '' });

export const MEMBER_TYPE_OPTIONS = [
    { value: 'FATHER', label: 'Father' },
    { value: 'MOTHER', label: 'Mother' },
    { value: 'SPOUSE', label: 'Spouse' },
    { value: 'CHILD', label: 'Child' },
] as const;

export const ADDRESS_TYPE_OPTIONS = [
    { value: 'CURRENT', label: 'Current' },
    { value: 'PERMANENT', label: 'Permanent' },
    { value: 'OFFICE', label: 'Office' },
    { value: 'MAILING', label: 'Mailing' },
] as const;

export const ACCOUNT_TYPE_OPTIONS = [
    { value: 'SALARY', label: 'Salary Account' },
    { value: 'SAVINGS', label: 'Savings Account' },
    { value: 'CURRENT', label: 'Current Account' },
    { value: 'NRI', label: 'NRI Account' },
    { value: 'JOINT', label: 'Joint Account' },
] as const;

export const newMember = (): MemberEntry => ({
    type: '',
    name: '',
    phone_code: '',
    phone: '',
    email: '',
    gender: '',
    blood_group: '',
    qualification: '',
    nationality: '',
    religion: '',
    birth_date: '',
    anniversary_date: '',
});

export const newAddress = (): AddressEntry => ({ type: 'PERMANENT', address: '' });

export const newAccount = (): AccountEntry => ({
    account_type: '',
    account_name: '',
    bank_name: '',
    account_no: '',
    ifsc_no: '',
    branch_name: '',
    branch_city: '',
});

export const GENDER_OPTIONS = [
    { value: 'MALE', label: 'Male' },
    { value: 'FEMALE', label: 'Female' },
    { value: 'OTHER', label: 'Other' },
] as const;

export const QUALIFICATION_OPTIONS = [
    { value: 'SECONDARY', label: 'Secondary' },
    { value: 'INTERMEDIATE', label: 'Intermediate' },
    { value: 'DIPLOMA', label: 'Diploma' },
    { value: 'BACHELORS', label: 'Bachelors' },
    { value: 'MASTERS', label: 'Masters' },
    { value: 'DOCTORATE', label: 'Doctorate' },
] as const;

export const WORKING_HOURS_OPTIONS = Array.from({ length: 24 }, (_, i) => ({
    value: i + 1,
    label: `${i + 1} ${i + 1 === 1 ? 'hour' : 'hours'}`,
}));

export const LUNCH_DURATION_OPTIONS = [
    { value: 0, label: 'None' },
    ...Array.from({ length: 12 }, (_, i) => ({
        value: (i + 1) * 15,
        label: `${(i + 1) * 15} minutes`,
    })),
];

export const PERMISSION_TYPE_OPTIONS = [
    { value: 'READ', label: 'Read' },
    { value: 'WRITE', label: 'Write' },
] as const;

export const ID_CARD = {
    BG_W: 665,
    BG_H: 1055,
    AVATAR_X: 144,
    AVATAR_Y: 106,
    AVATAR_D: 374,
    AVATAR_CX: 331,
    AVATAR_CY: 293,
    AVATAR_R: 187,
    BOX_X: 0,
    BOX_Y: 513,
    BOX_W: 665,
    BOX_H: 300,
    NAME_COLOR: '#006B6B',
    FONT_NAME: 48,
    FONT_DESIGNATION: 28,
    FONT_ROW: 22,
} as const;

export const BLOOD_GROUP_OPTIONS = [
    { value: 'A_POS', label: 'A+' },
    { value: 'A_NEG', label: 'A-' },
    { value: 'B_POS', label: 'B+' },
    { value: 'B_NEG', label: 'B-' },
    { value: 'AB_POS', label: 'AB+' },
    { value: 'AB_NEG', label: 'AB-' },
    { value: 'O_POS', label: 'O+' },
    { value: 'O_NEG', label: 'O-' },
] as const;

export const MARITAL_STATUS_OPTIONS = [
    { value: 'SINGLE', label: 'Single' },
    { value: 'MARRIED', label: 'Married' },
    { value: 'DIVORCED', label: 'Divorced' },
    { value: 'WIDOWED', label: 'Widowed' },
] as const;

const byLabelOtherLast = (a: { value: string; label: string }, b: { value: string; label: string }) => {
    if (a.value === 'OTHER') return 1;
    if (b.value === 'OTHER') return -1;
    return a.label.localeCompare(b.label);
};

export const RELIGION_OPTIONS = (Object.entries(RELIGIONS) as [Religion, string][])
    .map(([value, label]) => ({ value, label }))
    .sort(byLabelOtherLast);

export const withoutBlankRows = (form: EmployeeFormData): EmployeeFormData => ({
    ...form,
    records: form.records.filter((d) => !!(d.name.trim() || d.number.trim())),
    accounts: form.accounts.filter((a) => !accountIsBlank(a)),
    members: form.members.filter((f) => !memberIsBlank(f)),
    addresses: form.addresses.filter((a) => !addressIsBlank(a)),
});

export const toDirtyView = (form: EmployeeFormData) => ({
    ...form,
    avatar_url: form.avatar_url?.startsWith('blob:') ? 'new-photo' : undefined,
});

export const EMPTY_FORM: EmployeeFormData = {
    name: '',
    gender: '',
    phone_code: '',
    phone: '',
    email: '',
    designation: '',
    department: '',
    qualification: '',
    avatar_url: '',
    photo_url: '',
    birth_date: '',
    blood_group: '',
    marital_status: '',
    members: [],
    addresses: [],
    accounts: [],
    records: [],
    nationality: '',
    religion: '',
    setting_birthday_wish: true,
    setting_generate_attendance: false,
    setting_task_reminders: true,
    is_owner: false,
    start_time: '10:00',
    working_hours: 9,
    break_duration: 60,
    permissions: [
        { module: 'CHECKLISTS', type: 'READ' as const },
        { module: 'CHAINLISTS', type: 'READ' as const },
    ],
};
