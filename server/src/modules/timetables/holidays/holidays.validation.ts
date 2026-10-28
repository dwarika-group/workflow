import { z } from 'zod';
import type { ValidationSchema } from 'middleware/validation.middleware';

const paramSchema = z.object({ holiday_id: z.string().cuid() });
export const iHolidayParam: ValidationSchema = { schema: paramSchema, type: 'params' };
export type HolidayParam = z.infer<typeof paramSchema>;

const updateHolidaySchema = z.object({
    status: z.enum(['OPEN', 'HALF_DAY', 'CLOSED']),
});

export const iUpdateHoliday: ValidationSchema = {
    schema: updateHolidaySchema,
    type: 'body',
};

export type UpdateHolidayBody = z.infer<typeof updateHolidaySchema>;
