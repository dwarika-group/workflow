import type { Request, Response } from 'express';
import { emitToUser } from 'core/emitter';
import { sendError, sendSuccess } from 'util/response.util';
import type { HttpError } from 'util/errors.util';
import type { PinMetadata } from 'util/pin.util';
import { removePin, requestPinOtp, resetPin, verifyPin, verifyPinOtp } from './pin.service';
import { Restriction } from 'util/restriction';

const respond = async (res: Response, perform: () => Promise<unknown>, message: string | (() => string)) => {
    try {
        const data = await perform();
        return sendSuccess(res)
            .message(typeof message === 'string' ? message : message())
            .data(data)
            .send();
    } catch (failure) {
        const error = failure as HttpError & { releaseAt?: number; expired?: boolean };
        if (error.releaseAt)
            return sendError(res)
                .message(error.message)
                .code(429)
                .data({ restriction: Restriction.QUOTA_EXHAUSTED, release_at: error.releaseAt })
                .send();
        if (error.expired) return sendError(res).message(error.message).code(422).data({ expired: true }).send();
        throw failure;
    }
};

const publish = async (req: Request, change: () => Promise<PinMetadata | { updated_at: string }>) => {
    const metadata = await change();
    emitToUser(req.user!.id, 'employees:pin:modify', metadata);
    return metadata;
};

// A session id is unique to one sign-in, so PIN codes and proofs stay with the session that asked.
const sessionScope = (req: Request): string => req.decoded!.sid;

const formatPinEntry = (entry: number): string => String(entry).padStart(4, '0');

export const unlock = (req: Request, res: Response) =>
    respond(res, () => verifyPin(req.user!.id, req.body.pin), 'App unlocked successfully.');
export const requestOtp = (req: Request, res: Response) =>
    respond(res, () => requestPinOtp(req.user!.id, sessionScope(req), req.body.action), 'Enter the code sent.');
export const verifyOtp = (req: Request, res: Response) =>
    respond(
        res,
        () => verifyPinOtp(req.user!.id, sessionScope(req), req.body.action, req.body.otp),
        'OTP verified successfully.',
    );
export const reset = (req: Request, res: Response) => {
    let created = false;
    return respond(
        res,
        () =>
            publish(req, async () => {
                const result = await resetPin(
                    req.user!.id,
                    sessionScope(req),
                    formatPinEntry(req.body.pin.entry_1),
                    req.body.verification,
                );
                created = result.created;
                return result.metadata;
            }),
        () => (created ? 'PIN set up successfully.' : 'PIN changed successfully.'),
    );
};
export const remove = (req: Request, res: Response) =>
    respond(
        res,
        async () => {
            await publish(req, () => removePin(req.user!.id, sessionScope(req), req.body.verification));
        },
        'PIN removed successfully.',
    );
