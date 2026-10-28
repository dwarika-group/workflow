import { z } from 'zod';
import type { ValidationSchema } from 'middleware/validation.middleware';

export { iEmployeeParam } from 'modules/performance/performance.validation';
export type { EmployeeParam } from 'modules/performance/performance.validation';

const querySchema = z.object({
    from: z.coerce.date(),
    to: z.coerce.date(),
});
export const iQuery: ValidationSchema = { schema: querySchema, type: 'query' };

export type QueryRange = z.infer<typeof querySchema>;
