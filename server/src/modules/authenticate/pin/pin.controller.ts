import type { Request, Response } from 'express';
import { emitToUser } from 'core/emitter';
import { sendError, sendSuccess } from 'util/response.util';
import type { HttpError } from 'util/errors.util';
import type { PinMetadata } from 'util/pin.util';
import { changePin, pinStatus, removePin, requestPinOtp, setupPin, verifyPin, verifyPinOtp } from './pin.service';

const respond = async (res: Response, perform: () => Promise<unknown>, message: string) => {
    try {
        return sendSuccess(res)
            .message(message)
            .data(await perform())
            .send();
    } catch (failure) {
        const error = failure as HttpError & { releaseAt?: number; expired?: boolean; sessionLimit?: boolean };
        if (error.releaseAt)
            return sendError(res)
                .message(error.message)
                .code(429)
                .data({ release_at: error.releaseAt, ...(error.sessionLimit && { session_limit: true }) })
                .send();
        if (error.expired) return sendError(res).message(error.message).code(422).data({ expired: true }).send();
        throw failure;
    }
};

const publish = async (req: Request, change: () => Promise<PinMetadata>) => {
    const metadata = await change();
    emitToUser(req.user!.id, 'employees:pin:modify', metadata);
    return metadata;
};

const sessionScope = (req: Request): string => {
    const { device, session_id } = req.decoded!;
    return session_id ? `${device}:${session_id}` : device;
};

export const status = (req: Request, res: Response) =>
    respond(res, () => pinStatus(req.user!.id), 'PIN settings loaded.');
export const setup = (req: Request, res: Response) =>
    respond(
        res,
        () => publish(req, () => setupPin(req.user!.id, sessionScope(req), req.body.pin, req.body.proof)),
        'PIN set.',
    );
export const unlock = (req: Request, res: Response) =>
    respond(res, () => verifyPin(req.user!.id, req.body.pin), 'PIN verified.');
export const requestOtp = (req: Request, res: Response) =>
    respond(
        res,
        () => requestPinOtp(req.user!.id, sessionScope(req), req.body.action, req.decoded!.session_expires_at),
        'Enter the code sent.',
    );
export const verifyOtp = (req: Request, res: Response) =>
    respond(res, () => verifyPinOtp(req.user!.id, sessionScope(req), req.body.action, req.body.otp), 'OTP verified.');
export const change = (req: Request, res: Response) =>
    respond(
        res,
        () => publish(req, () => changePin(req.user!.id, sessionScope(req), 'change', req.body.pin, req.body.proof)),
        'PIN changed.',
    );
export const reset = (req: Request, res: Response) =>
    respond(
        res,
        () => publish(req, () => changePin(req.user!.id, sessionScope(req), 'reset', req.body.pin, req.body.proof)),
        'PIN reset.',
    );
export const remove = (req: Request, res: Response) =>
    respond(res, () => publish(req, () => removePin(req.user!.id, sessionScope(req), req.body.proof)), 'PIN removed.');
