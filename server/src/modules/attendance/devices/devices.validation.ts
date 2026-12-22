import { z } from 'zod';
import type { ValidationSchema } from 'middleware/validation.middleware';

export { iDeviceParam } from 'modules/attendance/attendance.validation';
export type { DeviceParam } from 'modules/attendance/attendance.validation';

const deviceCreateSchema = z.object({
    name: z.string().min(1).max(100),
    timezone: z.string().min(1).max(50),
});
export const iDeviceCreate: ValidationSchema = { schema: deviceCreateSchema, type: 'body' };

const deviceUpdateSchema = z.object({
    name: z.string().min(1).max(100),
    timezone: z.string().min(1).max(50),
});
export const iDeviceUpdate: ValidationSchema = { schema: deviceUpdateSchema, type: 'body' };

export type DeviceCreateBody = z.infer<typeof deviceCreateSchema>;
export type DeviceUpdateBody = z.infer<typeof deviceUpdateSchema>;
