import { z } from 'zod';
import type { ValidationSchema } from 'middleware/validation.middleware';

const chainlistListQuerySchema = z.object({
    page: z.coerce.number().int().min(1).default(1),
    order: z.enum(['NEWEST', 'OLDEST']).default('NEWEST'),
});
export const iChainlistListQuery: ValidationSchema = { schema: chainlistListQuerySchema, type: 'query' };

const chainlistSearchQuerySchema = z.object({
    q: z.string().min(1).max(50),
    page: z.coerce.number().int().min(1).default(1),
    order: z.enum(['NEWEST', 'OLDEST']).default('NEWEST'),
});
export const iChainlistSearchQuery: ValidationSchema = { schema: chainlistSearchQuerySchema, type: 'query' };

export type ChainlistListQuery = z.infer<typeof chainlistListQuerySchema>;
export type ChainlistSearchQuery = z.infer<typeof chainlistSearchQuerySchema>;
