import type { Employee, EmployeeFormData } from 'providers/EmployeeProvider';

export interface EmployeeDialogInstance {
    mode: 'create' | 'edit' | 'view';
    item?: Employee;
    createData?: Partial<EmployeeFormData> | null;
    forceEnable: boolean;
    pendingFiles?: { avatarFile?: File; recordFiles?: Record<number, File> };
    serverErrors?: Record<string, string[]>;
}
