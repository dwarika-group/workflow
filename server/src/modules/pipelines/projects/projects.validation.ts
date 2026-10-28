import { z } from 'zod';
import type { ValidationSchema } from 'middleware/validation.middleware';

const paramSchema = z.object({ project_id: z.string().cuid() });
export const iProjectParam: ValidationSchema = { schema: paramSchema, type: 'params' };
export type ProjectParam = z.infer<typeof paramSchema>;

const searchSchema = z.object({
    q: z.string().min(1).max(50),
    page: z.coerce.number().int().min(1).default(1),
    order: z.enum(['NEWEST', 'OLDEST']).default('NEWEST'),
    year: z.coerce.number().int().min(2026).max(2100).optional(),
});
export const iSearch: ValidationSchema = { schema: searchSchema, type: 'query' };

const projectCreateItemSchema = z.object({
    blueprint_id: z.string().cuid(),
    name: z.string().min(5).max(100),
    start_number: z.coerce.number().int().min(1).max(999999).default(1),
});
const projectCreateSchema = z.array(projectCreateItemSchema).min(1).max(100);
export const iProjectCreate: ValidationSchema = { schema: projectCreateSchema, type: 'body' };

const projectUpdateSchema = z.object({
    name: z.string().min(5).max(100),
    doer_mode: z.enum(['EVERYONE', 'WHITELIST', 'BLACKLIST']).default('EVERYONE'),
    doer_ids: z.array(z.string().cuid()),
});
export const iProjectUpdate: ValidationSchema = { schema: projectUpdateSchema, type: 'body' };

const projectFormSettingUpdateSchema = z.object({
    setting_internal_form_enabled: z.boolean(),
    setting_external_form_enabled: z.boolean(),
});
export const iProjectFormSettingUpdate: ValidationSchema = { schema: projectFormSettingUpdateSchema, type: 'body' };

export type SearchQuery = z.infer<typeof searchSchema>;
export type ProjectCreateItem = z.infer<typeof projectCreateItemSchema>;
export type ProjectCreateBody = z.infer<typeof projectCreateSchema>;
export type ProjectUpdateBody = z.infer<typeof projectUpdateSchema>;
export type ProjectFormSettingUpdateBody = z.infer<typeof projectFormSettingUpdateSchema>;
