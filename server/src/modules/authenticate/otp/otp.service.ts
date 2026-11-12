import { err } from 'util/errors.util';
import { buildUserShape } from 'util/user.util';
import { enqueueNotification, toWhatsappNumber } from 'util/notification.util';
import type { RequestOtpResult, VerifyOtpResult } from './otp.types';
import { checkQuota, claimRequest, generate, releaseRequest, store, trackGenRequest, verify } from './otp.store';
import { cachePermissions, cacheUser, generateTokens, revokeRefreshToken } from 'util/token.util';
import { findEmployeeByPhone, findEmployeeWithPermissionsByPhone } from './otp.model';
import { shapeAuthEmployee } from './otp.view';

const phoneFieldError = (message: string, code: number) => err(message, code, { error: { phone: [message] } });

export const issueOtp = async (phone: string): Promise<RequestOtpResult> => {
    const quotaReleaseAt = await checkQuota(phone);
    if (quotaReleaseAt)
        throw err('Too many incorrect attempts made.', 429, {
            releaseAt: quotaReleaseAt,
        });

    const user = await findEmployeeByPhone(phone);

    if (!user) throw phoneFieldError('This number is not registered.', 404);
    if (user.deleted_at) throw phoneFieldError('Your account has been deactivated.', 403);

    const claim = await claimRequest(phone);
    if (!claim.claimed) return { expiresAt: claim.expiresAt };

    const genReleaseAt = await trackGenRequest(phone);
    if (genReleaseAt) {
        await releaseRequest(phone);
        throw err('Too many OTP requests made.', 429, { releaseAt: genReleaseAt });
    }

    const otp = generate();
    await store(phone, otp);
    try {
        await enqueueNotification({
            text: `Your OTP is ${otp}, valid for 5 minutes - do not share it with anyone.`,
            phone: toWhatsappNumber(user.phone_code, phone),
            email: user.email || undefined,
            expiresInSeconds: claim.expiresAt - Math.floor(Date.now() / 1000),
            urgent: true,
        });
    } catch (e) {
        await releaseRequest(phone);
        throw e;
    }
    return { expiresAt: claim.expiresAt };
};

export const signInWithOtp = async (phone: string, otp: string, device: string): Promise<VerifyOtpResult> => {
    await verify(phone, otp);

    const user = await findEmployeeWithPermissionsByPhone(phone);

    if (!user) throw err('User could not be found.', 404);
    if (user.deleted_at) throw err('Your account has been deactivated.', 403);

    await revokeRefreshToken(user.id, device);
    const tokens = await generateTokens(device, user);
    const permissions = user.permissions.map((p) => ({ module: p.name, status: p.status }));
    await cachePermissions(user.id, permissions);
    await cacheUser(user.id, buildUserShape(user));

    return {
        auth: tokens,
        data: {
            employee: shapeAuthEmployee(user),
            permissions,
        },
    };
};
