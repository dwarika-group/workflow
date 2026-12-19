import { z } from 'zod';
import type { ValidationSchema } from 'middleware/validation.middleware';

const listSchema = z.strictObject({
    page: z.coerce.number().int().min(1).default(1),
});
export const iList: ValidationSchema = { schema: listSchema, type: 'query' };
export type ListQuery = z.infer<typeof listSchema>;
