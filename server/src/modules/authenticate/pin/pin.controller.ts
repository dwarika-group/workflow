import type { Request, Response } from 'express';
import { emitToUser } from 'core/emitter';
import { sendError, sendSuccess } from 'util/response.util';
import type { HttpError } from 'util/errors.util';
import type { PinMetadata } from 'util/pin.util';
import { changePin, removePin, requestPinOtp, setupPin, verifyPin, verifyPinOtp } from './pin.service';

const respond = async (res: Response, perform: () => Promise<unknown>, message: string) => {
    try {
        return sendSuccess(res)
            .message(message)
            .data(await perform())
            .send();
    } catch (failure) {
        const error = failure as HttpError & { releaseAt?: number; expired?: boolean };
        if (error.releaseAt)
            return sendError(res).message(error.message).code(429).data({ release_at: error.releaseAt }).send();
        if (error.expired) return sendError(res).message(error.message).code(422).data({ expired: true }).send();
        throw failure;
    }
};

const publish = async (req: Request, change: () => Promise<PinMetadata | { updated_at: string }>) => {
    const metadata = await change();
    emitToUser(req.user!.id, 'employees:pin:modify', metadata);
    return metadata;
};

const sessionScope = (req: Request): string => {
    const { device, session_id } = req.decoded!;
    return session_id ? `${device}:${session_id}` : device;
};

const formatPinEntry = (entry: number): string => String(entry).padStart(4, '0');

export const setup = (req: Request, res: Response) =>
    respond(
        res,
        () =>
            publish(req, () =>
                setupPin(req.user!.id, sessionScope(req), formatPinEntry(req.body.pin.entry_1), req.body.verification),
            ),
        'PIN set up successfully.',
    );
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
export const change = (req: Request, res: Response) =>
    respond(
        res,
        () =>
            publish(req, () =>
                changePin(
                    req.user!.id,
                    sessionScope(req),
                    'CHANGE',
                    formatPinEntry(req.body.pin.entry_1),
                    req.body.verification,
                ),
            ),
        'PIN changed successfully.',
    );
export const reset = (req: Request, res: Response) =>
    respond(
        res,
        () =>
            publish(req, () =>
                changePin(
                    req.user!.id,
                    sessionScope(req),
                    'RESET',
                    formatPinEntry(req.body.pin.entry_1),
                    req.body.verification,
                ),
            ),
        'PIN reset successfully.',
    );
export const remove = (req: Request, res: Response) =>
    respond(
        res,
        async () => {
            await publish(req, () => removePin(req.user!.id, sessionScope(req), req.body.verification));
        },
        'PIN removed successfully.',
    );

export const ping = (_req: Request, res: Response) => sendSuccess(res).message('Lock canceled.').send();
