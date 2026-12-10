import { z } from 'zod';
import type { ValidationSchema } from 'middleware/validation.middleware';

const pipelineListQuery = z
    .object({
        page: z.coerce.number().int().min(1).max(Number.MAX_SAFE_INTEGER).default(1),
        order: z.enum(['NEWEST', 'OLDEST']).default('NEWEST'),
    })
    .strict();
const pipelineSearchQuery = pipelineListQuery.extend({ q: z.string().trim().min(1).max(50) });

export const iPipelineList: ValidationSchema = { schema: pipelineListQuery, type: 'query' };
export const iPipelineSearch: ValidationSchema = { schema: pipelineSearchQuery, type: 'query' };
export type PipelineListQuery = z.infer<typeof pipelineListQuery>;
export type PipelineSearchQuery = z.infer<typeof pipelineSearchQuery>;
