import { z } from 'zod';
import type { ValidationSchema } from 'middleware/validation.middleware';
import { DEVICE_NAME_MAX, DEVICE_NAME_MIN, DEVICE_TIMEZONE_MAX } from 'util/deviceLimits';
import { DEVICE_SCREENSAVER_FILE, DEVICE_SCREENSAVER_NAME_MAX, SCREENSAVER_MESSAGES } from 'util/deviceScreensavers';
import { NAIVE_TIMESTAMP } from 'modules/attendance/records/records.validation';
import {
    DEVICE_LOG_LINE_MAX,
    DEVICE_LOGS_BATCH_MAX,
    DEVICE_PUNCH_BATCH_MAX,
    DEVICE_VITALS_FACES_MAX,
} from './devices.constants';

export { iDeviceParam } from 'modules/attendance/attendance.validation';
export type { DeviceParam } from 'modules/attendance/attendance.validation';

const deviceFormSchema = z.object({
    name: z.string().trim().min(DEVICE_NAME_MIN).max(DEVICE_NAME_MAX),
    timezone: z.string().min(1).max(DEVICE_TIMEZONE_MAX),
    status: z.enum(['ENABLED', 'DISABLED']),
});
export const iDeviceForm: ValidationSchema = { schema: deviceFormSchema, type: 'body' };

const screensaverName = z.string().trim().min(1, SCREENSAVER_MESSAGES.name).max(DEVICE_SCREENSAVER_NAME_MAX);

const screensaverCreateSchema = z.object({ name: screensaverName });
export const iScreensaverCreate: ValidationSchema = { schema: screensaverCreateSchema, type: 'body' };

const screensaverModifySchema = z.object({ name: screensaverName });
export const iScreensaverModify: ValidationSchema = { schema: screensaverModifySchema, type: 'body' };

const screensaverFileParamSchema = z.object({
    device_id: z.string().cuid(),
    filename: z.string().regex(DEVICE_SCREENSAVER_FILE),
});
export const iScreensaverFileParam: ValidationSchema = { schema: screensaverFileParamSchema, type: 'params' };

const deviceScreensaversSchema = z.object({}).strict();
export const iDeviceScreensavers: ValidationSchema = { schema: deviceScreensaversSchema, type: 'query' };

const listSchema = z
    .object({
        page: z.coerce.number().int().min(1).default(1),
        order: z.enum(['ASC', 'DSC']).default('ASC'),
    })
    .strict();
export const iList: ValidationSchema = { schema: listSchema, type: 'query' };

const searchSchema = z
    .object({
        q: z.string().min(1).max(50),
        page: z.coerce.number().int().min(1).default(1),
        order: z.enum(['ASC', 'DSC']).default('ASC'),
    })
    .strict();
export const iSearch: ValidationSchema = { schema: searchSchema, type: 'query' };

const deviceEmployeesSchema = z.object({ page: z.coerce.number().int().min(1).default(1) }).strict();
export const iDeviceEmployees: ValidationSchema = { schema: deviceEmployeesSchema, type: 'query' };

const pairingCodeSchema = z.object({ code: z.string().min(1).max(128) });
export const iPairingCode: ValidationSchema = { schema: pairingCodeSchema, type: 'body' };

const deviceEmployeeParamSchema = z.object({ device_id: z.string().cuid(), employee_id: z.string().cuid() });
export const iDeviceEmployeeParam: ValidationSchema = { schema: deviceEmployeeParamSchema, type: 'params' };

const punchSchema = z.object({
    employee_id: z.string().cuid(),
    status: z.enum(['IN', 'OUT']),
    checked_at: z.string().regex(NAIVE_TIMESTAMP, 'Timestamp is invalid.'),
});
const punchBatchSchema = z.array(punchSchema).min(1).max(DEVICE_PUNCH_BATCH_MAX);
export const iPunchBatch: ValidationSchema = { schema: punchBatchSchema, type: 'body' };

export type PairingCodeBody = z.infer<typeof pairingCodeSchema>;
export type ScreensaverCreateBody = z.infer<typeof screensaverCreateSchema>;
export type ScreensaverModifyBody = z.infer<typeof screensaverModifySchema>;
export type ScreensaverFileParam = z.infer<typeof screensaverFileParamSchema>;
export type DeviceEmployeesQuery = z.infer<typeof deviceEmployeesSchema>;
export type DeviceEmployeeParam = z.infer<typeof deviceEmployeeParamSchema>;
export type PunchEntry = z.infer<typeof punchSchema>;
export type DeviceFormBody = z.infer<typeof deviceFormSchema>;
export type ListQuery = z.infer<typeof listSchema>;
export type SearchQuery = z.infer<typeof searchSchema>;
export type DeviceOrder = ListQuery['order'];

const count = z.number().int().nonnegative();

export const deviceVitalsSchema = z.object({
    battery_percent: z.number().int().min(0).max(100).optional(),
    battery_charging: z.boolean(),
    battery_source: z.enum(['AC', 'USB', 'WIRELESS', 'DOCK']).optional(),
    battery_temperature: z.number().min(-100).max(200).optional(),
    battery_health: z.enum(['GOOD', 'OVERHEAT', 'DEAD', 'OVER_VOLTAGE', 'COLD', 'FAILURE']).optional(),
    battery_voltage: z.number().int().positive().max(100_000).optional(),
    volume_percent: z.number().int().min(0).max(100).optional(),
    ringer_mode: z.enum(['RING', 'VIBRATE', 'SILENT']).optional(),
    ringer_control: z.boolean().optional(),
    tilt_angle: z.number().min(0).max(180).optional(),
    screen_heading: z.number().min(0).max(360).optional(),
    thermal_status: z.enum(['NONE', 'LIGHT', 'MODERATE', 'SEVERE', 'CRITICAL', 'EMERGENCY', 'SHUTDOWN']).optional(),
    widget: z.enum(['CLOCK', 'CAMERA', 'SCREENSAVER']),
    faces: z.array(z.string().min(1).max(64)).max(DEVICE_VITALS_FACES_MAX),
    device_time: count,
    timezone: z.string().min(1).max(DEVICE_TIMEZONE_MAX),
    network_type: z.enum(['WIFI', 'CELLULAR', 'ETHERNET', 'OTHER', 'NONE']),
    network_signal: z.number().int().min(-200).max(0).optional(),
    network_level: z.number().int().min(0).max(4).optional(),
    network_speed: count.optional(),
    network_ip: z.string().max(64).optional(),
    location_status: z.enum(['UNAVAILABLE', 'OFF', 'SEARCHING', 'LOCKED', 'OUTSIDE']),
    location_distance: count.optional(),
    queued_punches: count,
    memory_free: count.optional(),
    memory_total: count.optional(),
    storage_free: count.optional(),
    storage_total: count.optional(),
    uptime: count,
    model: z.string().max(100),
    android_version: z.string().max(20),
    app_version: z.string().max(50).optional(),
});

export type DeviceVitals = z.infer<typeof deviceVitalsSchema>;

export const deviceVitalsTargetSchema = z.object({ id: z.string().cuid() });

export const deviceLogsSchema = z.object({
    lines: z.array(z.string().max(DEVICE_LOG_LINE_MAX)).min(1).max(DEVICE_LOGS_BATCH_MAX),
});

export const deviceRingerSchema = z.object({ id: z.string().cuid(), mode: z.enum(['RING', 'VIBRATE', 'SILENT']) });

export const deviceVolumeSchema = z.object({ id: z.string().cuid(), direction: z.enum(['UP', 'DOWN']) });
