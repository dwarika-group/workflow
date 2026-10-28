import { z } from 'zod';
import type { ValidationSchema } from 'middleware/validation.middleware';

const deviceParamSchema = z.object({ device_id: z.string().cuid() });
export const iDeviceParam: ValidationSchema = { schema: deviceParamSchema, type: 'params' };
export type DeviceParam = z.infer<typeof deviceParamSchema>;

const employeeParamSchema = z.object({ employee_id: z.string().cuid() });
export const iEmployeeParam: ValidationSchema = { schema: employeeParamSchema, type: 'params' };
export type EmployeeParam = z.infer<typeof employeeParamSchema>;
