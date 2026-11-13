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

const createSchema = z.object({
    employee_id: z.string().cuid(),
    device_id: z.string().cuid(),
    status: z.enum(['IN', 'OUT']),
    checked_at: z.string().regex(/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}$/, 'Timestamp is invalid.'),
});
const createBodySchema = z.union([createSchema, z.array(createSchema).min(1)]);
export const iCreate: ValidationSchema = { schema: createBodySchema, type: 'body' };

export type ListQuery = z.infer<typeof listSchema>;
export type CreateEntry = z.infer<typeof createSchema>;
export type CreateBody = z.infer<typeof createBodySchema>;
