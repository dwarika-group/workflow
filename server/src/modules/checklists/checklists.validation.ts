import { z } from 'zod';
import { MIN_TASK_CHARS, MAX_TASK_CHARS, MAX_TASK_ASSIGNMENTS, MAX_REMARKS_CHARS } from 'util/checklistLimits';
import { fromZonedWallClock } from 'util/timezone.util';
import type { ValidationSchema } from 'middleware/validation.middleware';

const paramSchema = z.object({ task_id: z.string().cuid() });
export const iTaskParam: ValidationSchema = { schema: paramSchema, type: 'params' };
export type TaskParam = z.infer<typeof paramSchema>;

const listSchema = z.object({
    page: z.coerce.number().int().min(1).default(1),
    order: z.enum(['NEWEST', 'OLDEST']).default('OLDEST'),
});
export const iList: ValidationSchema = { schema: listSchema, type: 'query' };

const searchSchema = z.object({
    q: z.string().min(1).max(50),
    task_id: z.string().cuid().optional(),
    page: z.coerce.number().int().min(1).default(1),
    order: z.enum(['NEWEST', 'OLDEST']).default('NEWEST'),
});
export const iSearch: ValidationSchema = { schema: searchSchema, type: 'query' };

const frequencyEnum = z.enum(['DAILY', 'WEEKLY', 'FORTNIGHTLY', 'MONTHLY', 'QUARTERLY', 'SEMIANNUALLY', 'ANNUALLY']);
const priorityEnum = z.enum(['HIGH', 'MEDIUM', 'LOW']);

const plannedDateSchema = z.union([
    z.iso.date().transform((date) => fromZonedWallClock(new Date(date))),
    z.iso.datetime({ offset: true }).transform((date) => new Date(date)),
]);

const createItemSchema = z.object({
    name: z.string().max(MAX_TASK_CHARS).trim().min(MIN_TASK_CHARS),
    doer_id: z.string().cuid(),
    planned_at: plannedDateSchema,
    frequency: frequencyEnum.optional(),
    priority: priorityEnum.default('LOW'),
    backfill_dates: z.array(z.iso.date()).max(100).optional(),
});
const createSchema = z.array(createItemSchema).min(1).max(MAX_TASK_ASSIGNMENTS);
export const iCreate: ValidationSchema = { schema: createSchema, type: 'body' };

const backfillPreviewSchema = z
    .array(createItemSchema.omit({ backfill_dates: true }).required({ frequency: true }))
    .min(1)
    .max(MAX_TASK_ASSIGNMENTS);
export const iBackfillPreview: ValidationSchema = { schema: backfillPreviewSchema, type: 'body' };

const remarks = z.string().max(MAX_REMARKS_CHARS).trim();
const optionalRemarks = remarks.transform((value) => value || null).optional();
const remarksSchema = z.object({ remarks: remarks.min(1) });
const revisionSchema = z.object({ remarks: optionalRemarks }).default({});
export const iRemarks: ValidationSchema = { schema: remarksSchema, type: 'body' };
export const iRevision: ValidationSchema = { schema: revisionSchema, type: 'body' };
export type RemarksBody = z.infer<typeof remarksSchema>;
export type RevisionBody = z.infer<typeof revisionSchema>;

const postponeSchema = z.object({
    planned_at: plannedDateSchema,
    remarks: optionalRemarks,
});
export const iPostpone: ValidationSchema = { schema: postponeSchema, type: 'body' };

export type ListQuery = z.infer<typeof listSchema>;
export type SearchQuery = z.infer<typeof searchSchema>;
export type CreateItem = z.infer<typeof createItemSchema>;
export type CreateBody = z.infer<typeof createSchema>;
export type BackfillPreviewBody = z.infer<typeof backfillPreviewSchema>;
export type PostponeBody = z.infer<typeof postponeSchema>;
