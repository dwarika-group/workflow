import type { StorageSummary } from 'providers/AuthProvider';
import type { EmployeeFormData } from 'providers/EmployeeProvider';

export type TabId = 'general' | 'id-card' | 'records' | 'account' | 'members' | 'address';

export interface EmployeeDialogProps {
    isOpen: boolean;
    mode: 'create' | 'edit' | 'view';
    employeeId?: string;
    initialData?: Partial<EmployeeFormData>;
    storage?: StorageSummary;
    initialAvatarFile?: File;
    initialRecordFiles?: Record<number, File>;
    is_owner?: boolean;
    actingIsOwner?: boolean;
    forceEnable?: boolean;
    serverFieldErrors?: Record<string, string[]>;
    onConfirm: (data: EmployeeFormData, avatarFile?: File, recordFiles?: Record<number, File>) => void;
    onCancel: () => void;
}
