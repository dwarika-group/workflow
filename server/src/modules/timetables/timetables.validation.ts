import { z } from 'zod';
import type { ValidationSchema } from 'middleware/validation.middleware';

const listSchema = z.object({
    page: z.coerce.number().int().min(1).default(1),
    order: z.enum(['NEWEST', 'OLDEST']).default('NEWEST'),
    year: z.coerce.number().int().min(2026).max(2100).optional(),
});

export const iList: ValidationSchema = {
    schema: listSchema,
    type: 'query',
};

export type ListQuery = z.infer<typeof listSchema>;
