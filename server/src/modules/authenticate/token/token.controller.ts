import { cookieValues, verifyFirst, verifyRefresh } from 'util/token.util';
import type { Request, Response } from 'express';
import { sendSuccess } from 'util/response.util';
import { err } from 'util/errors.util';
import { setAccessCookie, clearAuthCookies } from 'modules/authenticate/authenticate.cookies';
import { signout, refreshAccessToken } from './token.service';

export const refreshToken = async (req: Request, res: Response) => {
    const result = await refreshAccessToken(req.decoded!.device, req.user!, req.decoded);
    setAccessCookie(res, result.auth.access_token);
    return sendSuccess(res)
        .message('Token refreshed successfully.')
        .data({ employee_id: result.employee_id, permissions: result.permissions })
        .send();
};

export const revokeToken = async (req: Request, res: Response) => {
    const access = req.decoded!;
    const { decoded: refresh } = await verifyFirst(cookieValues(req.headers.cookie, 'refresh'), verifyRefresh);
    if (
        access.id !== refresh.id ||
        access.device !== refresh.device ||
        (refresh.session_id && access.session_id !== refresh.session_id)
    ) {
        throw err('Authentication tokens do not belong to the same session.', 401);
    }

    await signout(access.device, req.cookies.access, req.user!.id);
    clearAuthCookies(res);
    return sendSuccess(res).message('Signed out successfully.').send();
};
