import { resolvePermissions } from 'util/user.util';
import type { AuthUser, JwtPayload } from 'util/types.util';
import type { RefreshTokenResult } from './token.types';
import { blacklistAccessToken, revokeRefreshToken, rotateAccessToken } from 'util/token.util';
import { withLatestEmployeeActivity } from 'modules/employees/employees.activity';
import { pinStatus } from '../pin/pin.service';

export const refreshAccessToken = async (
    device: string,
    user: AuthUser,
    refresh?: JwtPayload,
): Promise<RefreshTokenResult> => {
    const access_token = rotateAccessToken(device, user, refresh);
    const permissions = await resolvePermissions(user.id);
    const { locked_at: _cachedLockedAt, ...account } = user;
    const [employee] = await withLatestEmployeeActivity([account]);
    return { auth: { access_token }, employee: { ...employee!, ...(await pinStatus(user.id)) }, permissions };
};

export const signout = async (device: string, accessToken: string, userId: string): Promise<void> => {
    await blacklistAccessToken(accessToken);
    await revokeRefreshToken(userId, device);
};
