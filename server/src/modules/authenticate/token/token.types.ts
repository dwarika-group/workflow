import type { SessionEmployee } from 'modules/employees/employees.service';

export interface RefreshTokenResult {
    auth: { access_token: string };
    employee: SessionEmployee;
}
