import type { StorageSummary } from 'providers/AuthProvider';
import type { Permission } from 'providers/AuthProvider';
import type { Nationality } from 'components/Picker/NationalityPicker';
import type { RELIGIONS } from './EmployeeProvider.model';
import type { EmployeeActivity } from './employeePresence';

export type { Nationality } from 'components/Picker/NationalityPicker';

export type Gender = 'MALE' | 'FEMALE' | 'OTHER';

export type BloodGroup = 'A_POS' | 'A_NEG' | 'B_POS' | 'B_NEG' | 'AB_POS' | 'AB_NEG' | 'O_POS' | 'O_NEG';

export type Qualification = 'SECONDARY' | 'INTERMEDIATE' | 'DIPLOMA' | 'BACHELORS' | 'MASTERS' | 'DOCTORATE';

export type MaritalStatus = 'SINGLE' | 'MARRIED' | 'DIVORCED' | 'WIDOWED';

export type Religion = keyof typeof RELIGIONS;

export type MemberType = 'FATHER' | 'MOTHER' | 'SPOUSE' | 'CHILD';

export type AddressType = 'CURRENT' | 'PERMANENT' | 'OFFICE' | 'MAILING';

export type AccountType = 'SALARY' | 'SAVINGS' | 'CURRENT' | 'NRI' | 'JOINT';

export interface MemberEntry {
    type: MemberType | '';
    name: string;
    phone_code: string;
    phone: string;
    email: string;
    gender: Gender | '';
    blood_group: BloodGroup | '';
    qualification: Qualification | '';
    nationality: Nationality | '';
    religion: Religion | '';
    birth_date: string;
    anniversary_date: string;
}

export interface AddressEntry {
    type: AddressType | '';
    address: string;
}

export interface AccountEntry {
    account_type: AccountType | '';
    account_name: string;
    bank_name: string;
    account_no: string;
    ifsc_no: string;
    branch_name: string;
    branch_city: string;
}

export interface RecordEntry {
    id?: string;
    name: string;
    number: string;
    url?: string;
}

export interface Employee {
    id: string;
    is_owner?: boolean;
    registered_on?: string;
    is_deleted?: boolean;
    is_detailed?: boolean;
    is_pending?: boolean;
    name: string;
    designation?: string;
    avatar_url?: string;
    photo_url?: string;
    activity?: EmployeeActivity;
    phone_code: string;
    phone: string;
    permissions: Permission[];
    gender?: Gender;
    email?: string;
    qualification?: Qualification;
    department?: string;
    birth_date?: string;
    blood_group?: BloodGroup;
    marital_status?: MaritalStatus;
    members?: MemberEntry[];
    addresses?: AddressEntry[];
    accounts?: AccountEntry[];
    records?: RecordEntry[];
    nationality?: Nationality;
    religion?: Religion;
    setting_birthday_wish?: boolean;
    setting_generate_attendance?: boolean;
    setting_task_reminders?: boolean;
    start_time?: string;
    working_hours?: number;
    break_duration?: number;
    storage?: StorageSummary;
}

export interface EmployeeFormData {
    name: string;
    gender: Gender | '';
    phone_code: string;
    phone: string;
    email: string;
    designation: string;
    department: string;
    qualification: Qualification | '';
    avatar_url: string;
    photo_url: string;
    birth_date: string;
    blood_group: BloodGroup | '';
    marital_status: MaritalStatus | '';
    members: MemberEntry[];
    addresses: AddressEntry[];
    accounts: AccountEntry[];
    records: RecordEntry[];
    nationality: Nationality | '';
    religion: Religion | '';
    setting_birthday_wish: boolean;
    setting_generate_attendance: boolean;
    setting_task_reminders: boolean;
    is_owner: boolean;
    start_time: string;
    working_hours: number | '';
    break_duration: number | '';
    permissions: Permission[];
}

export type ServerFieldErrors = Partial<Record<keyof EmployeeFormData, string>>;

export type EmployeeUpdateHandler = (employee: Employee) => void;
export type SessionInvalidatedHandler = () => void;

export interface EmployeeContextValue {
    employees: Employee[];
    setEmployees: React.Dispatch<React.SetStateAction<Employee[]>>;
    addEmployee: (employee: Employee) => void;
    removeEmployee: (id: string) => void;
    patchEmployee: (id: string, patch: Partial<Employee>) => void;
    applyCreatedEmployee: (employee: Employee) => void;
    applyUpdatedEmployee: (employee: Employee) => void;
    subscribeEmployeeUpdated: (handler: EmployeeUpdateHandler) => () => void;
    subscribeSessionInvalidated: (handler: SessionInvalidatedHandler) => () => void;
    getEmployeeById: (id: string) => Employee | undefined;
}
