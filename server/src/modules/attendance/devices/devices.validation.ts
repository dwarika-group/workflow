import { z } from 'zod';
import type { ValidationSchema } from 'middleware/validation.middleware';

export { iDeviceParam } from 'modules/attendance/attendance.validation';
export type { DeviceParam } from 'modules/attendance/attendance.validation';

const wifiPasswordSchema = z.string().min(5).max(300);

const deviceCreateSchema = z.object({
    name: z.string().min(1).max(100),
    serial_number: z.string().min(1).max(50),
    mac_address: z.string().min(1).max(25),
    wifi_ssid: z.string().min(1).max(100),
    wifi_password: wifiPasswordSchema,
    timezone: z.string().min(1).max(50),
});
export const iDeviceCreate: ValidationSchema = { schema: deviceCreateSchema, type: 'body' };

const deviceUpdateSchema = z.object({
    name: z.string().min(1).max(100),
    wifi_ssid: z.string().min(1).max(100),
    wifi_password: wifiPasswordSchema,
    timezone: z.string().min(1).max(50),
});
export const iDeviceUpdate: ValidationSchema = { schema: deviceUpdateSchema, type: 'body' };

export type DeviceCreateBody = z.infer<typeof deviceCreateSchema>;
export type DeviceUpdateBody = z.infer<typeof deviceUpdateSchema>;
