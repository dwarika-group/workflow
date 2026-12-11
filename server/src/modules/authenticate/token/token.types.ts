import type { Permission } from 'util/types.util';

export interface RefreshTokenResult {
    auth: { access_token: string };
    employee_id: string;
    permissions: Permission[];
}
