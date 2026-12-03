import { z } from 'zod';
import type { ValidationSchema } from 'middleware/validation.middleware';
import { REPEAT_START_DAY_MESSAGE, isAllowedRepeatStart } from 'util/repeating.util';

const paramSchema = z.object({ repeating_id: z.string().cuid() });
export const iRepeatingParam: ValidationSchema = { schema: paramSchema, type: 'params' };
export type RepeatingParam = z.infer<typeof paramSchema>;

const REPEATING_FREQUENCY_ENUM = z.enum([
    'DAILY',
    'WEEKLY',
    'FORTNIGHTLY',
    'MONTHLY',
    'QUARTERLY',
    'SEMIANNUALLY',
    'ANNUALLY',
]);

const repeatingCreateSchema = z
    .object({
        project_id: z.string().cuid(),
        name: z.string().min(1).max(100),
        frequency: REPEATING_FREQUENCY_ENUM,
        starts_at: z.coerce.date(),
    })
    .refine((data) => isAllowedRepeatStart(data.starts_at), {
        message: REPEAT_START_DAY_MESSAGE,
        path: ['starts_at'],
    });
export const iRepeatingCreate: ValidationSchema = { schema: repeatingCreateSchema, type: 'body' };

const repeatingListQuerySchema = z.object({ page: z.coerce.number().int().min(1).default(1) });
export const iRepeatingListQuery: ValidationSchema = { schema: repeatingListQuerySchema, type: 'query' };

const repeatingLimitCheckSchema = z.object({
    project_id: z.string().cuid(),
    frequency: REPEATING_FREQUENCY_ENUM,
});
export const iRepeatingLimitCheck: ValidationSchema = { schema: repeatingLimitCheckSchema, type: 'query' };

const repeatingSearchQuerySchema = z.object({
    q: z.string().min(1).max(50),
    page: z.coerce.number().int().min(1).default(1),
    order: z.enum(['NEWEST', 'OLDEST']).default('NEWEST'),
    year: z.coerce.number().int().min(2026).max(2100).optional(),
});
export const iRepeatingSearchQuery: ValidationSchema = { schema: repeatingSearchQuerySchema, type: 'query' };

export type RepeatingCreateBody = z.infer<typeof repeatingCreateSchema>;
export type RepeatingListQuery = z.infer<typeof repeatingListQuerySchema>;
export type RepeatingLimitCheckQuery = z.infer<typeof repeatingLimitCheckSchema>;
export type RepeatingSearchQuery = z.infer<typeof repeatingSearchQuerySchema>;
