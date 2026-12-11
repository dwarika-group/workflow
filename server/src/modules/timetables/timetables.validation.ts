import { optionalListYear } from 'util/list.util';
import { z } from 'zod';
import type { ValidationSchema } from 'middleware/validation.middleware';

export const MAX_TIMETABLE_DATES = 30;

export const timetableNoteSchema = z.string().max(100).trim().min(10);
export const timetableDateSchema = z
    .union([z.iso.date(), z.iso.datetime({ offset: true })])
    .transform((value) => new Date(value));

const listSchema = z.object({
    page: z.coerce.number().int().min(1).default(1),
    order: z.enum(['NEWEST', 'OLDEST']).default('NEWEST'),
    year: optionalListYear,
});

export const iList: ValidationSchema = {
    schema: listSchema,
    type: 'query',
};

export type ListQuery = z.infer<typeof listSchema>;
