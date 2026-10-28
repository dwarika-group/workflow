import { z } from 'zod';
import type { ValidationSchema } from 'middleware/validation.middleware';

const zPhone = z.string().regex(/^\d{4,15}$/, 'Enter a valid phone number.');
const zOtp = z
    .string()
    .length(4)
    .regex(/^\d{4}$/, 'OTP must be 4 digits.');

const requestOtpSchema = z.object({ phone: zPhone });
const verifyOtpSchema = z.object({ phone: zPhone, otp: zOtp });

export const iRequest: ValidationSchema = { schema: requestOtpSchema, type: 'body' };
export const iVerify: ValidationSchema = { schema: verifyOtpSchema, type: 'body' };

export type RequestOtpBody = z.infer<typeof requestOtpSchema>;
export type VerifyOtpBody = z.infer<typeof verifyOtpSchema>;
