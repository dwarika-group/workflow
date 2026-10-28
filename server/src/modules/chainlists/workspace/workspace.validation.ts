import { z } from 'zod';
import type { ValidationSchema } from 'middleware/validation.middleware';

const blueprintParamSchema = z.object({ blueprint_id: z.string().cuid() });
export const iBlueprintParam: ValidationSchema = { schema: blueprintParamSchema, type: 'params' };
export type BlueprintParam = z.infer<typeof blueprintParamSchema>;

const workspaceListQuerySchema = z.object({
    page: z.coerce.number().int().min(1).default(1),
    order: z.enum(['NEWEST', 'OLDEST']).default('NEWEST'),
    year: z.coerce.number().int().min(2026).max(2100).optional(),
});
export const iWorkspaceListQuery: ValidationSchema = { schema: workspaceListQuerySchema, type: 'query' };

const workspaceSearchQuerySchema = z.object({
    q: z.string().min(1).max(50),
    page: z.coerce.number().int().min(1).default(1),
    order: z.enum(['NEWEST', 'OLDEST']).default('NEWEST'),
    year: z.coerce.number().int().min(2026).max(2100).optional(),
});
export const iWorkspaceSearchQuery: ValidationSchema = { schema: workspaceSearchQuerySchema, type: 'query' };

export type WorkspaceListQuery = z.infer<typeof workspaceListQuerySchema>;
export type WorkspaceSearchQuery = z.infer<typeof workspaceSearchQuerySchema>;
