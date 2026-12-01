import { cookieValues, verifyAccess, verifyFirst, verifyRefresh } from 'util/token.util';
import type { Request, Response } from 'express';
import { sendSuccess } from 'util/response.util';
import { setAccessCookie, clearAuthCookies } from 'modules/authenticate/authenticate.cookies';
import { signout, refreshAccessToken } from './token.service';

export const refreshToken = async (req: Request, res: Response) => {
    const result = await refreshAccessToken(req.decoded!.device, req.user!, req.decoded);
    setAccessCookie(res, result.auth.access_token);
    return sendSuccess(res)
        .message('Token refreshed successfully.')
        .data({ employee: result.employee, permissions: result.permissions })
        .send();
};

const ignoreInvalidToken = (error: unknown): null => {
    if ((error as { code?: number } | null)?.code === 401) return null;
    throw error;
};

export const revokeToken = async (req: Request, res: Response) => {
    const access = await verifyFirst(cookieValues(req.headers.cookie, 'access'), verifyAccess).catch(
        ignoreInvalidToken,
    );
    const refresh = await verifyFirst(cookieValues(req.headers.cookie, 'refresh'), verifyRefresh).catch(
        ignoreInvalidToken,
    );
    const session = refresh ?? access;
    if (session) {
        const accessToken =
            access?.decoded.id === session.decoded.id && access.decoded.device === session.decoded.device
                ? access.token
                : undefined;
        await signout(session.decoded.device, accessToken, session.decoded.id);
    }
    clearAuthCookies(res);
    return sendSuccess(res).message('Signed out successfully.').send();
};
