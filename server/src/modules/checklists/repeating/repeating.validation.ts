import { z } from 'zod';
import type { ValidationSchema } from 'middleware/validation.middleware';

export { iList, iSearch } from 'modules/checklists/checklists.validation';
export type { ListQuery, SearchQuery } from 'modules/checklists/checklists.validation';

const paramSchema = z.object({ repeating_id: z.string().cuid() });
export const iRepeatingParam: ValidationSchema = { schema: paramSchema, type: 'params' };
export type RepeatingParam = z.infer<typeof paramSchema>;

const frequencyEnum = z.enum(['DAILY', 'WEEKLY', 'FORTNIGHTLY', 'MONTHLY', 'QUARTERLY', 'SEMIANNUALLY', 'ANNUALLY']);

const blueprintSchema = z.object({
    page: z.coerce.number().int().min(1).default(1),
    frequency: frequencyEnum,
});
export const iBlueprint: ValidationSchema = { schema: blueprintSchema, type: 'query' };

export type BlueprintQuery = z.infer<typeof blueprintSchema>;
