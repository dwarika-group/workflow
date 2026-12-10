import { z } from 'zod';
import type { ValidationSchema } from 'middleware/validation.middleware';

export { iEmployeeParam } from 'modules/performance/performance.validation';
export type { EmployeeParam } from 'modules/performance/performance.validation';

const querySchema = z.strictObject({
    from: z.coerce.date(),
    to: z.coerce.date(),
    page: z.coerce.number().int().min(1).default(1),
    order: z.enum(['NEWEST', 'OLDEST']).default('NEWEST'),
});
export const iQuery: ValidationSchema = { schema: querySchema, type: 'query' };

const searchSchema = querySchema.extend({ q: z.string().min(1).max(50) });
export const iSearch: ValidationSchema = { schema: searchSchema, type: 'query' };
export type SearchQuery = z.infer<typeof searchSchema>;
export type Query = z.infer<typeof querySchema>;
