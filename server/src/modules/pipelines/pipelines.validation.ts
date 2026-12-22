import { z } from 'zod';
import type { ValidationSchema } from 'middleware/validation.middleware';

const pageSchema = z.coerce.number().int().min(1).max(Number.MAX_SAFE_INTEGER).default(1);
const searchTermSchema = z.string().trim().min(1).max(50);

const pipelineTimeListQuery = z
    .object({
        page: pageSchema,
        order: z.enum(['NEW', 'OLD']).default('NEW'),
    })
    .strict();
const pipelineTimeSearchQuery = pipelineTimeListQuery.extend({ q: searchTermSchema });

const pipelineNameListQuery = z
    .object({
        page: pageSchema,
        order: z.enum(['ASC', 'DSC']).default('ASC'),
    })
    .strict();
const pipelineNameSearchQuery = pipelineNameListQuery.extend({ q: searchTermSchema });

export const iPipelineTimeList: ValidationSchema = { schema: pipelineTimeListQuery, type: 'query' };
export const iPipelineTimeSearch: ValidationSchema = { schema: pipelineTimeSearchQuery, type: 'query' };
export const iPipelineNameList: ValidationSchema = { schema: pipelineNameListQuery, type: 'query' };
export const iPipelineNameSearch: ValidationSchema = { schema: pipelineNameSearchQuery, type: 'query' };
export type PipelineTimeListQuery = z.infer<typeof pipelineTimeListQuery>;
export type PipelineTimeSearchQuery = z.infer<typeof pipelineTimeSearchQuery>;
export type PipelineNameListQuery = z.infer<typeof pipelineNameListQuery>;
export type PipelineNameSearchQuery = z.infer<typeof pipelineNameSearchQuery>;
