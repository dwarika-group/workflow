import { err } from 'util/errors.util';
import { buildUserShape } from 'util/user.util';
import { notificationSubject } from 'util/notificationSubject.util';
import { enqueueNotification, toWhatsappNumber } from 'util/notification.util';
import type { RequestOtpResult, VerifyOtpResult } from './otp.types';
import { formatOtpMessage, issueCode, verify } from './otp.store';
import { cachePermissions, cacheUser, generateTokens, revokeRefreshToken } from 'util/token.util';
import { findEmployeeByPhone, findEmployeeWithPermissionsByPhone } from './otp.model';
import { shapeAuthEmployee } from './otp.view';

const phoneFieldError = (message: string, code: number) => err(message, code, { error: { phone: [message] } });

export const issueOtp = async (phone: string): Promise<RequestOtpResult> => {
    const user = await findEmployeeByPhone(phone);

    if (!user) throw phoneFieldError('This number is not registered.', 404);
    if (user.deleted_at) throw phoneFieldError('Your account has been deactivated.', 403);

    const { code, expiresAt } = await issueCode(phone);
    await enqueueNotification({
        text: formatOtpMessage('Signin', code),
        subject: notificationSubject('Signin OTP'),
        phone: toWhatsappNumber(user.phone_code, phone),
        email: user.email || undefined,
        expiresInSeconds: expiresAt - Math.floor(Date.now() / 1000),
        urgent: true,
    });
    return { expiresAt };
};

export const signinWithOtp = async (phone: string, otp: string, device: string): Promise<VerifyOtpResult> => {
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
