import type { AuthUser, Permission } from 'util/types.util';

export interface RefreshTokenResult {
    auth: { access_token: string };
    employee: AuthUser;
    permissions: Permission[];
}
