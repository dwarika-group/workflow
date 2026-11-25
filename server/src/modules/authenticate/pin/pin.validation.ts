import { z } from 'zod';
import type { ValidationSchema } from 'middleware/validation.middleware';

export const zPin = z.string().regex(/^\d{4}$/, 'PIN must be 4 digits.');
const action = z.enum(['setup', 'change', 'reset', 'remove']);
const proof = z.string().regex(/^[A-Za-z0-9_-]{43}$/, 'PIN verification has expired.');

const pinSchema = z.object({ pin: zPin });
const requestSchema = z.object({ action });
const verifyOtpSchema = z.object({ action, otp: z.string().regex(/^\d{4}$/, 'OTP must be 4 digits.') });
const changeSchema = z
    .object({ pin: zPin, confirm_pin: zPin, proof })
    .refine(({ pin, confirm_pin }) => pin === confirm_pin, {
        message: 'PINs do not match.',
        path: ['confirm_pin'],
    });
const removeSchema = z.object({ proof });

export const iPin: ValidationSchema = { schema: pinSchema, type: 'body' };
export const iRequest: ValidationSchema = { schema: requestSchema, type: 'body' };
export const iVerifyOtp: ValidationSchema = { schema: verifyOtpSchema, type: 'body' };
export const iChange: ValidationSchema = { schema: changeSchema, type: 'body' };
export const iRemove: ValidationSchema = { schema: removeSchema, type: 'body' };

export type PinAction = z.infer<typeof action>;
