import { z } from 'zod';
import type { ValidationSchema } from 'middleware/validation.middleware';
import { getZonedYear } from 'util/timezone.util';

const querySchema = z.strictObject({
    year: z.coerce.number().int().min(2026).max(2100).default(getZonedYear),
});

export const iList: ValidationSchema = { schema: querySchema, type: 'query' };
export type LeaderboardQuery = z.infer<typeof querySchema>;
