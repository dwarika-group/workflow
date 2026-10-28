import { resolvePermissions } from 'util/user.util';
import type { AuthUser } from 'util/types.util';
import type { RefreshTokenResult } from './token.types';
import { blacklistAccessToken, revokeRefreshToken, rotateAccessToken } from 'util/token.util';

export const refreshAccessToken = async (device: string, user: AuthUser): Promise<RefreshTokenResult> => {
    const access_token = rotateAccessToken(device, user);
    const permissions = await resolvePermissions(user.id);
    return { auth: { access_token }, employee: user, permissions };
};

export const logout = async (device: string, accessToken: string | undefined, userId: string): Promise<void> => {
    if (accessToken) await blacklistAccessToken(accessToken);
    await revokeRefreshToken(userId, device);
};
