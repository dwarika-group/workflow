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

const repeatingLimitCheckSchema = z.object({
    project_id: z.string().cuid(),
    frequency: REPEATING_FREQUENCY_ENUM,
});
export const iRepeatingLimitCheck: ValidationSchema = { schema: repeatingLimitCheckSchema, type: 'params' };

export type RepeatingCreateBody = z.infer<typeof repeatingCreateSchema>;
export type RepeatingLimitCheckParams = z.infer<typeof repeatingLimitCheckSchema>;
