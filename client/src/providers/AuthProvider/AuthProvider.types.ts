import type { PERMISSIONS } from './AuthProvider.model';

export interface Permission {
    module: (typeof PERMISSIONS)[number]['id'];
    type: 'READ' | 'WRITE';
}

export interface AuthUser {
    id: string;
    name: string;
    phone: string;
    designation: string;
    avatar_url?: string;
    note: string;
    is_owner: boolean;
}

export interface AuthContextValue {
    user: AuthUser | null;
    permissions: Permission[] | undefined;
    permissionsPending: boolean;
    logout: () => void;
    setNote: (note: string) => void;
    setPermissions: (permissions: Permission[]) => void;
    setPermissionsPending: (pending: boolean) => void;
    updateUser: (fields: Partial<AuthUser>) => void;
}
