import { z } from 'zod';
import type { ValidationSchema } from 'middleware/validation.middleware';

const dayParamSchema = z.object({
    day: z.coerce.number().int().min(0).max(6),
});

export const iDayParam: ValidationSchema = {
    schema: dayParamSchema,
    type: 'params',
};

const updateWeekSchema = z.object({
    status: z.enum(['OPEN', 'HALF_DAY', 'CLOSED']),
});

export const iUpdateWeek: ValidationSchema = {
    schema: updateWeekSchema,
    type: 'body',
};

export type DayParam = z.infer<typeof dayParamSchema>;
export type UpdateWeekBody = z.infer<typeof updateWeekSchema>;
