import type { PERMISSIONS } from './AuthProvider.model';
import type { EmployeeActivity } from 'providers/EmployeeProvider/employeePresence';

export interface Permission {
    module: (typeof PERMISSIONS)[number]['id'];
    type: 'READ' | 'WRITE';
}

export interface AuthUser {
    id: string;
    name: string;
    phone: string;
    phone_code?: string;
    designation: string;
    avatar_url?: string;
    activity?: EmployeeActivity;
    note: string;
    is_owner: boolean;
    pin_enabled?: boolean;
    pin_updated_at?: string | null;
}

export interface AuthContextValue {
    user: AuthUser | null;
    authScreenOpen: boolean;
    permissions: Permission[] | undefined;
    pendingPermissions: Permission[] | null;
    signout: () => void;
    setNote: (note: string) => void;
    setPermissions: (permissions: Permission[]) => void;
    setPendingPermissions: (permissions: Permission[] | null) => void;
    updateUser: (fields: Partial<AuthUser>) => void;
}
