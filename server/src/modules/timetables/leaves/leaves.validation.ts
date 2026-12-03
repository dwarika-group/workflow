import { z } from 'zod';
import type { ValidationSchema } from 'middleware/validation.middleware';
import { timetableDateSchema, timetableNoteSchema } from '../timetables.validation';

const paramSchema = z.object({ leave_id: z.string().cuid() });
export const iLeaveParam: ValidationSchema = { schema: paramSchema, type: 'params' };
export type LeaveParam = z.infer<typeof paramSchema>;

const createLeaveItemSchema = z.object({
    employee_id: z.string().cuid(),
    note: timetableNoteSchema,
    date: timetableDateSchema,
    status: z.enum(['HALF_DAY', 'LEAVE', 'ON_DUTY']),
});

const createLeaveSchema = z.array(createLeaveItemSchema).min(1).max(100);

export const iCreateLeave: ValidationSchema = {
    schema: createLeaveSchema,
    type: 'body',
};

export const iUpdateLeave: ValidationSchema = {
    schema: createLeaveItemSchema,
    type: 'body',
};

export type CreateLeaveItem = z.infer<typeof createLeaveItemSchema>;
export type CreateLeaveBody = z.infer<typeof createLeaveSchema>;
export type UpdateLeaveBody = CreateLeaveItem;
