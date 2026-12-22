import { z } from 'zod';
import type { ValidationSchema } from 'middleware/validation.middleware';

export { iEmployeeParam } from 'modules/attendance/attendance.validation';
export type { EmployeeParam } from 'modules/attendance/attendance.validation';

const listSchema = z.object({
    from: z.coerce.date(),
    to: z.coerce.date(),
    device_id: z.string().cuid(),
});
export const iList: ValidationSchema = { schema: listSchema, type: 'query' };

export const NAIVE_TIMESTAMP = /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}$/;

export type ListQuery = z.infer<typeof listSchema>;
