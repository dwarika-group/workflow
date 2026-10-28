import { z } from 'zod';
import type { ValidationSchema } from 'middleware/validation.middleware';

const paramSchema = z.object({ employee_id: z.string().cuid() });
export const iEmployeeParam: ValidationSchema = { schema: paramSchema, type: 'params' };
export type EmployeeParam = z.infer<typeof paramSchema>;
