import { buildUserShape } from 'util/user.util';
import type { AuthUser } from 'util/types.util';

type AuthEmployeeRow = Parameters<typeof buildUserShape>[0];

export const shapeAuthEmployee = (user: AuthEmployeeRow): Omit<AuthUser, 'deleted_at'> => {
    const { deleted_at, ...rest } = buildUserShape(user);
    return rest;
};
