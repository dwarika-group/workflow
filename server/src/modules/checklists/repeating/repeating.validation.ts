import { z } from 'zod';
import type { ValidationSchema } from 'middleware/validation.middleware';

export { iList, iSearch } from 'modules/checklists/checklists.validation';
export type { ListQuery, SearchQuery } from 'modules/checklists/checklists.validation';

const paramSchema = z.object({ repeating_id: z.string().cuid() });
export const iRepeatingParam: ValidationSchema = { schema: paramSchema, type: 'params' };
export type RepeatingParam = z.infer<typeof paramSchema>;
