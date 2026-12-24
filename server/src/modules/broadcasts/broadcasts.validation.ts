import { z } from 'zod';
import type { ValidationSchema } from 'middleware/validation.middleware';
import { REPEAT_START_DAY_MESSAGE, isAllowedRepeatStart } from 'util/repeating.util';

const paramSchema = z.object({ broadcast_id: z.string().cuid() });
export const iBroadcastParam: ValidationSchema = { schema: paramSchema, type: 'params' };

const tabEnum = z.enum(['scheduled', 'sent']);

const listSchema = z
    .object({
        page: z.coerce.number().int().min(1).default(1),
        tab: tabEnum.default('scheduled'),
        order: z.enum(['NEW', 'OLD']).default('NEW'),
    })
    .strict();
export const iList: ValidationSchema = { schema: listSchema, type: 'query' };

const frequencyEnum = z.enum(['DAILY', 'WEEKLY', 'FORTNIGHTLY', 'MONTHLY', 'QUARTERLY', 'SEMIANNUALLY', 'ANNUALLY']);

const createSchema = z
    .object({
        message: z.string().min(50).max(1000),
        recipients: z.array(z.string().cuid()).default([]),
        cc_family: z.boolean().default(false),
        scheduled_at: z.coerce.date().optional(),
        frequency: frequencyEnum.optional(),
    })
    .refine((data) => !data.scheduled_at || data.scheduled_at > new Date(), {
        message: 'Schedule cannot be in past.',
        path: ['scheduled_at'],
    })
    .refine((data) => !data.frequency || !!data.scheduled_at, {
        message: 'Repeating broadcast needs schedule.',
        path: ['scheduled_at'],
    })
    .refine((data) => !data.frequency || !data.scheduled_at || isAllowedRepeatStart(data.scheduled_at), {
        message: REPEAT_START_DAY_MESSAGE,
        path: ['scheduled_at'],
    });
export const iCreate: ValidationSchema = { schema: createSchema, type: 'body' };

const searchSchema = z
    .object({
        q: z.string().min(1).max(50),
        page: z.coerce.number().int().min(1).default(1),
        tab: tabEnum.default('scheduled'),
        order: z.enum(['NEW', 'OLD']).default('NEW'),
    })
    .strict();
export const iSearch: ValidationSchema = { schema: searchSchema, type: 'query' };

export type BroadcastParam = z.infer<typeof paramSchema>;
export type ListQuery = z.infer<typeof listSchema>;
export type CreateBody = z.infer<typeof createSchema>;
export type SearchQuery = z.infer<typeof searchSchema>;
