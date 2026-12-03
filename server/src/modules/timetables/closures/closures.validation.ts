import { z } from 'zod';
import type { ValidationSchema } from 'middleware/validation.middleware';
import { timetableDateSchema, timetableNoteSchema } from '../timetables.validation';

const paramSchema = z.object({ closure_id: z.string().cuid() });
export const iClosureParam: ValidationSchema = { schema: paramSchema, type: 'params' };
export type ClosureParam = z.infer<typeof paramSchema>;

const createClosureItemSchema = z.object({
    note: timetableNoteSchema,
    date: timetableDateSchema,
    status: z.enum(['HALF_DAY', 'CLOSED']),
});

const createClosureSchema = z.array(createClosureItemSchema).min(1).max(100);

export const iCreateClosure: ValidationSchema = {
    schema: createClosureSchema,
    type: 'body',
};

export const iUpdateClosure: ValidationSchema = {
    schema: createClosureItemSchema,
    type: 'body',
};

export type CreateClosureItem = z.infer<typeof createClosureItemSchema>;
export type CreateClosureBody = z.infer<typeof createClosureSchema>;
export type UpdateClosureBody = CreateClosureItem;
