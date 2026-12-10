import { z } from 'zod';
import type { ValidationSchema } from 'middleware/validation.middleware';

const deducteeParamSchema = z.object({ deductee_id: z.string().cuid() });
export type DeducteeParam = z.infer<typeof deducteeParamSchema>;
export const iDeducteeParam: ValidationSchema = { schema: deducteeParamSchema, type: 'params' };

const discreditParamSchema = z.object({ discredit_id: z.string().cuid() });
export const iDiscreditParam: ValidationSchema = { schema: discreditParamSchema, type: 'params' };
export type DiscreditParam = z.infer<typeof discreditParamSchema>;

const listSchema = z.strictObject({
    page: z.coerce.number().int().min(1).default(1),
    order: z.enum(['NEWEST', 'OLDEST']).default('NEWEST'),
});
export const iList: ValidationSchema = { schema: listSchema, type: 'query' };

const createItemSchema = z.strictObject({
    deductor_id: z.string().cuid(),
    deductee_id: z.string().cuid(),
    note: z.string().min(10).max(100),
    points: z.number().int().min(-10).max(-1),
});
const createSchema = z.array(createItemSchema).min(1).max(100);
export const iCreate: ValidationSchema = { schema: createSchema, type: 'body' };

const modifySchema = z.strictObject({
    note: z.string().min(10).max(100),
    points: z.number().int().min(-10).max(-1),
});
export const iModify: ValidationSchema = { schema: modifySchema, type: 'body' };

const searchSchema = z.strictObject({
    q: z.string().min(1).max(50),
    page: z.coerce.number().int().min(1).default(1),
    order: z.enum(['NEWEST', 'OLDEST']).default('NEWEST'),
});
export const iSearch: ValidationSchema = {
    schema: searchSchema,
    type: 'query',
};

export type ListQuery = z.infer<typeof listSchema>;
export type CreateItem = z.infer<typeof createItemSchema>;
export type CreateBody = z.infer<typeof createSchema>;
export type ModifyBody = z.infer<typeof modifySchema>;
export type SearchQuery = z.infer<typeof searchSchema>;
