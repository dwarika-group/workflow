import { redis, dropByPattern } from 'config/cache.config';
import { err } from 'util/errors.util';
import { invalidateUser } from 'util/token.util';
import { shapePinMetadata } from 'util/pin.util';
import { notificationSubject } from 'util/notificationSubject.util';
import { enqueueNotification, toWhatsappNumber } from 'util/notification.util';
import { DETAIL_KEY, EMPLOYEE_KEY, SEARCH_ALL_PATTERN } from 'modules/employees/employees.constants';
import { formatOtpMessage, issueCode, verify } from '../otp/otp.store';
import { findPinEmployee, updatePinEmployee } from './pin.model';
import { clearPinAttempts, consumeProof, issueProof, otpScope, pinAttemptsError, reservePinAttempt } from './pin.store';
import { hashPin, matchesPin } from './pin.crypto';
import { zPin, type PinAction } from './pin.validation';

const PIN_OTP_PREFIX: Record<PinAction, string> = {
    setup: 'Setup PIN',
    reset: 'Forgot PIN',
    change: 'Change PIN',
    remove: 'Remove PIN',
};

const readEmployee = async (id: string) => {
    const employee = await findPinEmployee(id);
    if (!employee) throw err('Employee could not be found.', 404);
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
    const updatedAt = new Date(Math.max(Date.now(), (employee.pin_updated_at?.getTime() ?? 0) + 1));
    const result = await updatePinEmployee(employee.id, employee.pin_hash, employee.pin_updated_at, pinHash, updatedAt);
    if (result.count !== 1) throw err('Your PIN changed. Please try again.', 409);
    await Promise.all([
        invalidateUser(employee.id),
        redis.del(EMPLOYEE_KEY(employee.id), DETAIL_KEY(employee.id)),
        dropByPattern(SEARCH_ALL_PATTERN),
        clearPinAttempts(employee.id),
    ]);
    return shapePinMetadata({ pin_hash: pinHash, pin_updated_at: updatedAt });
};

export const setupPin = async (id: string, device: string, pin: string, proof: string) => {
    const value = zPin.parse(pin);
    const employee = await readEmployee(id);
    if (employee.pin_hash) throw err('A PIN is already set. Verify an OTP to change it.', 409);
    const verifiedVersion = await consumeProof(id, device, 'setup', proof);
    if (verifiedVersion !== (employee.pin_updated_at?.toISOString() ?? null))
        throw err('Your PIN changed. Request a new OTP.', 409);
    return savePin(employee, await hashPin(value));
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
    if (
        current.pin_hash !== employee.pin_hash ||
        current.pin_updated_at?.getTime() !== employee.pin_updated_at?.getTime()
    ) {
        throw err('Your PIN changed. Please try again.', 409);
    }
    await clearPinAttempts(id);
    return { ...shapePinMetadata(current), verified_at: new Date().toISOString() };
};

const readEmployeeForOtp = async (id: string, action: PinAction) => {
    if (action !== 'setup') return readEnabledEmployee(id);
    const employee = await readEmployee(id);
    if (employee.pin_hash) throw err('A PIN is already set. Verify an OTP to change it.', 409);
    return employee;
};

export const requestPinOtp = async (id: string, device: string, action: PinAction) => {
    const employee = await readEmployeeForOtp(id, action);
    const version = employee.pin_updated_at?.toISOString() ?? null;
    const { code, expiresAt } = await issueCode(otpScope(id, device, action), version);
    await enqueueNotification({
        text: formatOtpMessage(PIN_OTP_PREFIX[action], code),
        subject: notificationSubject(PIN_OTP_PREFIX[action]),
        phone: toWhatsappNumber(employee.phone_code, employee.phone),
        email: employee.email || undefined,
        expiresInSeconds: expiresAt - Math.floor(Date.now() / 1000),
        urgent: true,
    });
    return { expires_at: expiresAt };
};

export const verifyPinOtp = async (id: string, device: string, action: PinAction, otp: string) => {
    const employee = await readEmployeeForOtp(id, action);
    const version = employee.pin_updated_at?.toISOString() ?? null;
    let requestedVersion: string | null;
    try {
        requestedVersion = await verify(otpScope(id, device, action), otp);
    } catch (failure) {
        const error = failure as Error & { code?: number };
        if (error.code === 401) error.code = 422;
        throw failure;
    }
    if (requestedVersion !== version) throw err('Your PIN changed. Request a new OTP.', 409);
    return issueProof(id, device, action, version);
};

export const changePin = async (id: string, device: string, action: 'change' | 'reset', pin: string, proof: string) => {
    const value = zPin.parse(pin);
    const employee = await readEnabledEmployee(id);
    const verifiedVersion = await consumeProof(id, device, action, proof);
    if (verifiedVersion !== (employee.pin_updated_at?.toISOString() ?? null))
        throw err('Your PIN changed. Request a new OTP.', 409);
    return savePin(employee, await hashPin(value));
};

export const removePin = async (id: string, device: string, proof: string) => {
    const employee = await readEnabledEmployee(id);
    const verifiedVersion = await consumeProof(id, device, 'remove', proof);
    if (verifiedVersion !== (employee.pin_updated_at?.toISOString() ?? null))
        throw err('Your PIN changed. Request a new OTP.', 409);
    return savePin(employee, null);
};
