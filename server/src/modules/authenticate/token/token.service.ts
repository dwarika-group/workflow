import { resolvePermissions } from 'util/user.util';
import type { AuthUser, JwtPayload } from 'util/types.util';
import type { RefreshTokenResult } from './token.types';
import { blacklistAccessToken, revokeRefreshToken, rotateAccessToken } from 'util/token.util';

export const refreshAccessToken = async (
    device: string,
    user: AuthUser,
    refresh?: JwtPayload,
): Promise<RefreshTokenResult> => {
    const access_token = rotateAccessToken(device, user, refresh);
    const permissions = await resolvePermissions(user.id);
    return { auth: { access_token }, employee_id: user.id, permissions };
};

export const signout = async (device: string, accessToken: string, userId: string): Promise<void> => {
    await blacklistAccessToken(accessToken);
    await revokeRefreshToken(userId, device);
};
