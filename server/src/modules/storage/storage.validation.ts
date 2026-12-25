import { z } from 'zod';
import type { ValidationSchema } from 'middleware/validation.middleware';
import { optionalListYear } from 'util/list.util';
import { STORAGE_NAME_MAX } from 'util/storageLimits';

const paramSchema = z.object({ file_id: z.string().cuid() });
export const iFileParam: ValidationSchema = { schema: paramSchema, type: 'params' };

const listSchema = z
    .object({
        page: z.coerce.number().int().min(1).default(1),
        tab: z.enum(['owned', 'received']).default('owned'),
        order: z.enum(['NEW', 'OLD']).default('NEW'),
        year: optionalListYear,
    })
    .strict();
export const iList: ValidationSchema = { schema: listSchema, type: 'query' };

const searchSchema = listSchema.extend({ q: z.string().min(1).max(50) }).strict();
export const iSearch: ValidationSchema = { schema: searchSchema, type: 'query' };

const showSchema = z.object({ download: z.literal('1').optional() }).strict();
export const iShow: ValidationSchema = { schema: showSchema, type: 'query' };

const modifySchema = z
    .object({
        name: z.string().trim().min(1).max(STORAGE_NAME_MAX).optional(),
        public: z.boolean().optional(),
        color: z
            .string()
            .regex(/^#[0-9A-Fa-f]{6}$/)
            .nullable()
            .optional(),
        recipient_ids: z.array(z.string().cuid()).optional(),
    })
    .strict()
    .refine((data) => Object.keys(data).length > 0, { message: 'At least one field required.' });
export const iModify: ValidationSchema = { schema: modifySchema, type: 'body' };

export type FileParam = z.infer<typeof paramSchema>;
export type ListQuery = z.infer<typeof listSchema>;
export type SearchQuery = z.infer<typeof searchSchema>;
export type ShowQuery = z.infer<typeof showSchema>;
export type ModifyBody = z.infer<typeof modifySchema>;
