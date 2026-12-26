import { readSessionEmployee } from 'modules/employees/employees.service';
import type { AuthUser, JwtPayload } from 'util/types.util';
import type { RefreshTokenResult } from './token.types';
import { blacklistAccessToken, revokeRefreshToken, rotateAccessToken } from 'util/token.util';
import { disconnectSession } from 'core/socket';

export const refreshAccessToken = async (user: AuthUser, refresh: JwtPayload): Promise<RefreshTokenResult> => {
    const access_token = rotateAccessToken(user, refresh);
    return { auth: { access_token }, employee: await readSessionEmployee(user) };
};

export const signout = async (accessToken: string, userId: string, sessionId: string): Promise<void> => {
    await blacklistAccessToken(accessToken);
    await revokeRefreshToken(userId, sessionId);
    await disconnectSession(userId, sessionId);
};
