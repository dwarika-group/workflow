import { z } from 'zod';
import type { ValidationSchema } from 'middleware/validation.middleware';
import { MAX_TIMETABLE_DATES, timetableDateSchema, timetableNoteSchema } from '../timetables.validation';

const paramSchema = z.object({ closure_id: z.string().cuid() });
export const iClosureParam: ValidationSchema = { schema: paramSchema, type: 'params' };
export type ClosureParam = z.infer<typeof paramSchema>;

const closureDetailsSchema = z.strictObject({
    note: timetableNoteSchema,
    date: timetableDateSchema,
    status: z.enum(['HALF_DAY', 'CLOSED']),
});

const createClosureSchema = z
    .array(closureDetailsSchema.extend({ employee_id: z.string().cuid() }))
    .min(1)
    .max(MAX_TIMETABLE_DATES);

export const iCreateClosure: ValidationSchema = {
    schema: createClosureSchema,
    type: 'body',
};

export const iUpdateClosure: ValidationSchema = {
    schema: closureDetailsSchema,
    type: 'body',
};

export type CreateClosureItem = z.infer<typeof closureDetailsSchema>;
export type CreateClosureBody = z.infer<typeof createClosureSchema>;
export type UpdateClosureBody = CreateClosureItem;
