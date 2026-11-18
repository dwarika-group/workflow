import { redis, dropByPattern } from 'config/cache.config';
import { err } from 'util/errors.util';
import { invalidateUser } from 'util/token.util';
import { shapePinMetadata } from 'util/pin.util';
import { enqueueNotification, toWhatsappNumber } from 'util/notification.util';
import { DETAIL_KEY, EMPLOYEE_KEY, SEARCH_ALL_PATTERN } from 'modules/employees/employees.constants';
import { checkQuota, claimRequest, generate, releaseRequest, store, trackGenRequest, verify } from '../otp/otp.store';
import { findPinEmployee, updatePinEmployee } from './pin.model';
import {
    clearPinAttempts,
    consumeOtpVersion,
    consumeProof,
    issueProof,
    otpScope,
    rememberOtpVersion,
    reservePinAttempt,
} from './pin.store';
import { hashPin, matchesPin } from './pin.crypto';
import { zPin, type PinAction } from './pin.validation';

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

export const setupPin = async (id: string, pin: string) => {
    const value = zPin.parse(pin);
    const employee = await readEmployee(id);
    if (employee.pin_hash) throw err('A PIN is already set. Verify an OTP to change it.', 409);
    return savePin(employee, await hashPin(value));
};

export const verifyPin = async (id: string, pin: string) => {
    const value = zPin.parse(pin);
    const employee = await readEnabledEmployee(id);
    await reservePinAttempt(id);
    if (!(await matchesPin(value, employee.pin_hash!))) throw err('Incorrect PIN, try again.', 422);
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

export const requestPinOtp = async (id: string, device: string, action: PinAction) => {
    const employee = await readEnabledEmployee(id);
    const scope = otpScope(id, device, action);
    const releaseAt = await checkQuota(scope);
    if (releaseAt) throw err('Too many incorrect attempts made.', 429, { releaseAt });
    const claim = await claimRequest(scope);
    if (!claim.claimed) return { expires_at: claim.expiresAt };
    const generationReleaseAt = await trackGenRequest(`pin:${id}`);
    if (generationReleaseAt) {
        await releaseRequest(scope);
        throw err('Too many OTP requests made.', 429, { releaseAt: generationReleaseAt });
    }
    const otp = generate();
    await store(scope, otp);
    await rememberOtpVersion(scope, employee.pin_updated_at?.toISOString() ?? null);
    try {
        await enqueueNotification({
            text: `Your OTP to ${action} your app PIN is ${otp}, valid for 5 minutes. Do not share it with anyone.`,
            phone: toWhatsappNumber(employee.phone_code, employee.phone),
            email: employee.email || undefined,
            expiresInSeconds: claim.expiresAt - Math.floor(Date.now() / 1000),
            urgent: true,
        });
    } catch (error) {
        await releaseRequest(scope);
        throw error;
    }
    return { expires_at: claim.expiresAt };
};

export const verifyPinOtp = async (id: string, device: string, action: PinAction, otp: string) => {
    const employee = await readEnabledEmployee(id);
    const scope = otpScope(id, device, action);
    const releaseAt = await checkQuota(scope);
    if (releaseAt) throw err('Too many incorrect attempts made.', 429, { releaseAt });
    try {
        await verify(scope, otp);
    } catch (failure) {
        const error = failure as Error & { code?: number };
        if (error.code === 401) error.code = 422;
        throw failure;
    }
    const requestedVersion = await consumeOtpVersion(scope);
    if (requestedVersion !== (employee.pin_updated_at?.toISOString() ?? null))
        throw err('Your PIN changed. Request a new OTP.', 409);
    return issueProof(id, device, action, employee.pin_updated_at?.toISOString() ?? null);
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
