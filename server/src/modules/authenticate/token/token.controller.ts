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

export const revokeToken = async (req: Request, res: Response) => {
    await signout(req.decoded!.device, req.cookies.access, req.user!.id);
    clearAuthCookies(res);
    return sendSuccess(res).message('Signed out successfully.').send();
};
