import { z } from 'zod';
import type { ValidationSchema } from 'middleware/validation.middleware';

const paramSchema = z.object({ closure_id: z.string().cuid() });
export const iClosureParam: ValidationSchema = { schema: paramSchema, type: 'params' };
export type ClosureParam = z.infer<typeof paramSchema>;

const createClosureItemSchema = z.object({
    note: z.string().min(10).max(100),
    date: z.coerce.date(),
    status: z.enum(['HALF_DAY', 'CLOSED']),
});

const createClosureSchema = z.array(createClosureItemSchema).min(1).max(100);

export const iCreateClosure: ValidationSchema = {
    schema: createClosureSchema,
    type: 'body',
};

const updateClosureSchema = z.object({
    note: z.string().min(10).max(100),
    date: z.coerce.date(),
    status: z.enum(['HALF_DAY', 'CLOSED']),
});

export const iUpdateClosure: ValidationSchema = {
    schema: updateClosureSchema,
    type: 'body',
};

export type CreateClosureItem = z.infer<typeof createClosureItemSchema>;
export type CreateClosureBody = z.infer<typeof createClosureSchema>;
export type UpdateClosureBody = z.infer<typeof updateClosureSchema>;
