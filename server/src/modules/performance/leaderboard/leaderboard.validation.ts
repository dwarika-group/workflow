import { z } from 'zod';
import type { ValidationSchema } from 'middleware/validation.middleware';

export const iList: ValidationSchema = { schema: z.strictObject({}), type: 'query' };
