import { z } from 'zod';
import type { ValidationSchema } from 'middleware/validation.middleware';
import { REPEAT_START_DAY_MESSAGE, isAllowedRepeatStart } from 'util/repeating.util';

const paramSchema = z.object({ task_id: z.string().cuid() });
export const iTaskParam: ValidationSchema = { schema: paramSchema, type: 'params' };
export type TaskParam = z.infer<typeof paramSchema>;

const listSchema = z.object({
    page: z.coerce.number().int().min(1).default(1),
    order: z.enum(['NEWEST', 'OLDEST']).default('OLDEST'),
    year: z.coerce.number().int().min(2026).max(2100).optional(),
});
export const iList: ValidationSchema = { schema: listSchema, type: 'query' };

const searchSchema = z.object({
    q: z.string().min(1).max(50),
    task_id: z.string().cuid().optional(),
    page: z.coerce.number().int().min(1).default(1),
    order: z.enum(['NEWEST', 'OLDEST']).default('NEWEST'),
    year: z.coerce.number().int().min(2026).max(2100).optional(),
});
export const iSearch: ValidationSchema = { schema: searchSchema, type: 'query' };

const frequencyEnum = z.enum(['DAILY', 'WEEKLY', 'FORTNIGHTLY', 'MONTHLY', 'QUARTERLY', 'SEMIANNUALLY', 'ANNUALLY']);
const priorityEnum = z.enum(['HIGH', 'MEDIUM', 'LOW']);

const createItemSchema = z
    .object({
        name: z.string().min(10).max(100),
        doer_id: z.string().cuid(),
        planned_at: z.coerce.date(),
        frequency: frequencyEnum.optional(),
        priority: priorityEnum.default('LOW'),
    })
    .refine((item) => !item.frequency || isAllowedRepeatStart(item.planned_at), {
        message: REPEAT_START_DAY_MESSAGE,
        path: ['planned_at'],
    });
const createSchema = z.array(createItemSchema).min(1).max(100);
export const iCreate: ValidationSchema = { schema: createSchema, type: 'body' };

const postponeSchema = z.object({
    planned_at: z.coerce.date(),
});
export const iPostpone: ValidationSchema = { schema: postponeSchema, type: 'body' };

export type ListQuery = z.infer<typeof listSchema>;
export type SearchQuery = z.infer<typeof searchSchema>;
export type CreateItem = z.infer<typeof createItemSchema>;
export type CreateBody = z.infer<typeof createSchema>;
export type PostponeBody = z.infer<typeof postponeSchema>;
