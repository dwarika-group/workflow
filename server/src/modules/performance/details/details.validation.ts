import { z } from 'zod';
import type { ValidationSchema } from 'middleware/validation.middleware';

export { iEmployeeParam } from 'modules/performance/performance.validation';
export type { EmployeeParam } from 'modules/performance/performance.validation';

const querySchema = z.object({
    from: z.coerce.date(),
    to: z.coerce.date(),
    page: z.coerce.number().int().min(1).default(1),
});
export const iQuery: ValidationSchema = { schema: querySchema, type: 'query' };

export type Query = z.infer<typeof querySchema>;
