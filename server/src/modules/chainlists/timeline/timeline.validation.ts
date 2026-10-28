import { z } from 'zod';
import type { ValidationSchema } from 'middleware/validation.middleware';

export { iProjectParam, iRowParam } from 'modules/chainlists/chainlists.validation';
export type { ProjectParam, RowParam } from 'modules/chainlists/chainlists.validation';

const rowListQuerySchema = z.object({
    blueprint_id: z.string().cuid().optional(),
    page: z.coerce.number().int().min(1).default(1),
    order: z.enum(['NEWEST', 'OLDEST']).default('NEWEST'),
    year: z.coerce.number().int().min(2026).max(2100).optional(),
});
export const iRowListQuery: ValidationSchema = { schema: rowListQuerySchema, type: 'query' };

const rowSearchQuerySchema = z.object({
    blueprint_id: z.string().cuid().optional(),
    q: z.string().min(1).max(50),
    page: z.coerce.number().int().min(1).default(1),
    order: z.enum(['NEWEST', 'OLDEST']).default('NEWEST'),
    year: z.coerce.number().int().min(2026).max(2100).optional(),
});
export const iRowSearchQuery: ValidationSchema = { schema: rowSearchQuerySchema, type: 'query' };

const formDataSchema = z
    .array(
        z.object({
            label: z.string().min(1).max(50),
            data: z.union([z.string().max(500), z.array(z.string().max(500)).max(20)]),
        }),
    )
    .min(1)
    .max(20);

const rowCreateBodySchema = z.object({
    blueprint_id: z.string().cuid().optional(),
    items: formDataSchema,
});
export const iRowCreate: ValidationSchema = { schema: rowCreateBodySchema, type: 'body' };

export type RowListQuery = z.infer<typeof rowListQuerySchema>;
export type RowSearchQuery = z.infer<typeof rowSearchQuerySchema>;
export type FormDataEntry = z.infer<typeof formDataSchema>[number];
export type RowCreateBody = z.infer<typeof rowCreateBodySchema>;
