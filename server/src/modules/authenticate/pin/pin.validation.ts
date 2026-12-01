import { z } from 'zod';
import type { ValidationSchema } from 'middleware/validation.middleware';

export const zPin = z.string().regex(/^\d{4}$/, 'PIN must be 4 digits.');
const action = z.enum(['SETUP', 'CHANGE', 'RESET', 'REMOVE']);
const verification = z.string().regex(/^[A-Za-z0-9_-]{43}$/, 'PIN verification has expired.');

const pinSchema = z.object({ pin: zPin });
const requestSchema = z.object({ action });
const verifyOtpSchema = z.object({ action, otp: z.string().regex(/^\d{4}$/, 'OTP must be 4 digits.') });
const pinEntry = z.number().int().min(0).max(9999);
const confirmedPin = z
    .object({ entry_1: pinEntry, entry_2: pinEntry })
    .refine(({ entry_1, entry_2 }) => entry_1 === entry_2, {
        message: 'PINs do not match.',
        path: ['entry_2'],
    });
const changeSchema = z.object({ pin: confirmedPin, verification });
const removeSchema = z.object({ verification });

export const iPin: ValidationSchema = { schema: pinSchema, type: 'body' };
export const iRequest: ValidationSchema = { schema: requestSchema, type: 'body' };
export const iVerifyOtp: ValidationSchema = { schema: verifyOtpSchema, type: 'body' };
export const iChange: ValidationSchema = { schema: changeSchema, type: 'body' };
export const iRemove: ValidationSchema = { schema: removeSchema, type: 'body' };

export type PinAction = z.infer<typeof action>;
