import crypto from 'crypto';
import type { Request, Response } from 'express';
import { getDeviceCode } from 'util/device.util';
import { sendSuccess, sendError } from 'util/response.util';
import type { HttpError } from 'util/errors.util';
import { setAccessCookie, setRefreshCookie, setCsrfCookie } from 'modules/authenticate/authenticate.cookies';
import { issueOtp, signinWithOtp } from './otp.service';
import { Restriction } from 'util/restriction';

type QuotaError = HttpError & { releaseAt?: number };
type ExpiredError = HttpError & { expired?: boolean };

const replyQuota = (res: Response, err: QuotaError) => {
    return sendError(res)
        .message(err.message)
        .code(429)
        .data({ restriction: Restriction.QUOTA_EXHAUSTED, release_at: err.releaseAt })
        .send();
};

export const requestOtp = async (req: Request, res: Response) => {
    try {
        const result = await issueOtp(req.body.phone);
        return sendSuccess(res).message('Enter the code sent.').data({ expires_at: result.expiresAt }).send();
    } catch (e) {
        const error = e as QuotaError;
        if (error.releaseAt) return replyQuota(res, error);
        throw error;
    }
};

export const verifyOtp = async (req: Request, res: Response) => {
    try {
        const result = await signinWithOtp(req.body.phone, req.body.otp, getDeviceCode(req));
        const csrfToken = crypto.randomBytes(32).toString('hex');

        setAccessCookie(res, result.auth.access_token);
        setRefreshCookie(res, result.auth.refresh_token);
        setCsrfCookie(res, csrfToken);

        return sendSuccess(res).message('Signed in successfully.').data(result.data).send();
    } catch (e) {
        const error = e as QuotaError & ExpiredError;
        if (error.releaseAt) return replyQuota(res, error);
        if (error.expired) {
            return sendError(res).message(error.message).code(401).data({ expired: true }).send();
        }
        throw error;
    }
};
