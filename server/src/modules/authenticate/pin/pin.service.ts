import { err } from 'util/errors.util';
import { invalidateUser } from 'util/token.util';
import { shapePinMetadata } from 'util/pin.util';
import { notificationSubject } from 'util/notificationSubject.util';
import { enqueueNotification, toWhatsappNumber } from 'util/notification.util';
import { refreshEmployeeCache } from 'modules/employees/employees.cache';
import { formatOtpMessage, issueCode, verify } from '../otp/otp.store';
import { findPinEmployee, updatePinEmployee } from './pin.model';
import {
    clearPinAttempts,
    consumeProof,
    issueProof,
    otpLimitScope,
    otpScope,
    pinAttemptsError,
    reservePinAttempt,
} from './pin.store';
import { hashPin, matchesPin } from './pin.crypto';
import { zPin, type PinAction } from './pin.validation';

const readEmployee = async (id: string) => {
    const employee = await findPinEmployee(id);
    if (!employee) throw err('User could not be found.', 404);
    if (employee.deleted_at) throw err('Your account has been deactivated.', 403);
    return employee;
};

const readEnabledEmployee = async (id: string) => {
    const employee = await readEmployee(id);
    if (!employee.pin_hash) throw err('Set up your PIN first.', 409);
    return employee;
};

export const pinStatus = async (id: string) => shapePinMetadata(await readEmployee(id));

const savePin = async (employee: Awaited<ReturnType<typeof readEmployee>>, pinHash: string | null) => {
    const updatedAt = new Date(Math.max(Date.now(), (employee.locked_at?.getTime() ?? 0) + 1));
    const result = await updatePinEmployee(employee.id, employee.pin_hash, employee.locked_at, pinHash, updatedAt);
    if (result.count !== 1) throw err('PIN changed. Try again.', 409);
    await Promise.all([invalidateUser(employee.id), refreshEmployeeCache(employee.id), clearPinAttempts(employee.id)]);
    return updatedAt.toISOString();
};

export const verifyPin = async (id: string, pin: string) => {
    const value = zPin.parse(pin);
    const employee = await readEnabledEmployee(id);
    const { lastAttempt, releaseAt } = await reservePinAttempt(id);
    if (!(await matchesPin(value, employee.pin_hash!))) {
        if (lastAttempt) throw pinAttemptsError(releaseAt);
        throw err('Incorrect PIN, try again.', 422);
    }
    const current = await readEmployee(id);
    if (current.pin_hash !== employee.pin_hash || current.locked_at?.getTime() !== employee.locked_at?.getTime()) {
        throw err('PIN changed. Try again.', 409);
    }
    await clearPinAttempts(id);
    return shapePinMetadata(current);
};

const readEmployeeForOtp = (id: string, action: PinAction) =>
    action === 'REMOVE' ? readEnabledEmployee(id) : readEmployee(id);

const otpPurpose = (action: PinAction, hasPin: boolean) =>
    action === 'REMOVE' ? 'Remove PIN' : hasPin ? 'Reset PIN' : 'Setup PIN';

export const requestPinOtp = async (id: string, device: string, action: PinAction) => {
    const employee = await readEmployeeForOtp(id, action);
    const version = employee.locked_at?.toISOString() ?? null;
    const { code, expiresAt } = await issueCode(otpScope(id, device, action), version, otpLimitScope(id));
    const purpose = otpPurpose(action, Boolean(employee.pin_hash));
    await enqueueNotification({
        text: formatOtpMessage(purpose, code),
        subject: notificationSubject(purpose),
        phone: toWhatsappNumber(employee.phone_code, employee.phone),
        email: employee.email || undefined,
        expiresInSeconds: expiresAt - Math.floor(Date.now() / 1000),
        urgent: true,
    });
    return { expires_at: expiresAt };
};

export const verifyPinOtp = async (id: string, device: string, action: PinAction, otp: string) => {
    const employee = await readEmployeeForOtp(id, action);
    const version = employee.locked_at?.toISOString() ?? null;
    let requestedVersion: string | null;
    try {
        requestedVersion = await verify(otpScope(id, device, action), otp, otpLimitScope(id));
    } catch (failure) {
        const error = failure as Error & { code?: number };
        if (error.code === 401) error.code = 422;
        throw failure;
    }
    if (requestedVersion !== version) throw err('PIN changed. Request new OTP.', 409);
    return issueProof(id, device, action, version);
};

export const resetPin = async (id: string, device: string, pin: string, proof: string) => {
    const value = zPin.parse(pin);
    const employee = await readEmployee(id);
    const verifiedVersion = await consumeProof(id, device, 'RESET', proof);
    if (verifiedVersion !== (employee.locked_at?.toISOString() ?? null))
        throw err('PIN changed. Request new OTP.', 409);
    return {
        created: !employee.pin_hash,
        metadata: { locked_at: await savePin(employee, await hashPin(value)) },
    };
};

export const removePin = async (id: string, device: string, proof: string) => {
    const employee = await readEnabledEmployee(id);
    const verifiedVersion = await consumeProof(id, device, 'REMOVE', proof);
    if (verifiedVersion !== (employee.locked_at?.toISOString() ?? null))
        throw err('PIN changed. Request new OTP.', 409);
    return { updated_at: await savePin(employee, null) };
};
