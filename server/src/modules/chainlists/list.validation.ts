import { z } from 'zod';
import type { ValidationSchema } from 'middleware/validation.middleware';

const workspaceListQuerySchema = z.object({
    page: z.coerce.number().int().min(1).default(1),
    order: z.enum(['NEW', 'OLD']).default('NEW'),
});
export const iWorkspaceListQuery: ValidationSchema = { schema: workspaceListQuerySchema, type: 'query' };

const workspaceSearchQuerySchema = z.object({
    q: z.string().min(1).max(50),
    page: z.coerce.number().int().min(1).default(1),
    order: z.enum(['NEW', 'OLD']).default('NEW'),
});
export const iWorkspaceSearchQuery: ValidationSchema = { schema: workspaceSearchQuerySchema, type: 'query' };

const formListQuerySchema = z.object({
    page: z.coerce.number().int().min(1).default(1),
    order: z.enum(['ASC', 'DSC']).default('ASC'),
});
export const iFormListQuery: ValidationSchema = { schema: formListQuerySchema, type: 'query' };

const formSearchQuerySchema = z.object({
    q: z.string().min(1).max(50),
    page: z.coerce.number().int().min(1).default(1),
    order: z.enum(['ASC', 'DSC']).default('ASC'),
});
export const iFormSearchQuery: ValidationSchema = { schema: formSearchQuerySchema, type: 'query' };

export type WorkspaceListQuery = z.infer<typeof workspaceListQuerySchema>;
export type WorkspaceSearchQuery = z.infer<typeof workspaceSearchQuerySchema>;
export type FormListQuery = z.infer<typeof formListQuerySchema>;
export type FormSearchQuery = z.infer<typeof formSearchQuerySchema>;
