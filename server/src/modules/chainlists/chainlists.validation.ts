import { z } from 'zod';
import type { ValidationSchema } from 'middleware/validation.middleware';
import { FORM_TEXT_MAX_CHARS } from 'modules/pipelines/blueprints/blueprints.constants';

const attachmentFilename = z.string().regex(/^\d{26}\.(webp|pdf)$/);

const chainlistFileSchema = z
    .object({ type: z.enum(['photo', 'document']), name: attachmentFilename })
    .strict()
    .refine(({ type, name }) => name.endsWith(type === 'photo' ? '.webp' : '.pdf'));

const projectParamSchema = z.object({ project_id: z.string().cuid() });
export const iProjectParam: ValidationSchema = { schema: projectParamSchema, type: 'params' };

const projectBlueprintParamSchema = z.object({ project_id: z.string().cuid(), blueprint_id: z.string().cuid() });
export const iProjectBlueprintParam: ValidationSchema = { schema: projectBlueprintParamSchema, type: 'params' };

const formUploadBlueprintParamSchema = z.object({
    project_id: z.string().cuid(),
    blueprint_id: z.string().cuid(),
    type: z.enum(['photo', 'document']),
});
export const iFormUploadBlueprintParam: ValidationSchema = { schema: formUploadBlueprintParamSchema, type: 'params' };

const blueprintFileParamSchema = z.object({
    project_id: z.string().cuid(),
    blueprint_id: z.string().cuid(),
    type: z.enum(['photo', 'document']),
    filename: attachmentFilename,
});
export const iBlueprintFileParam: ValidationSchema = { schema: blueprintFileParamSchema, type: 'params' };

const stepFileParamSchema = blueprintFileParamSchema.extend({ step_id: z.string().cuid() });
export const iStepFileParam: ValidationSchema = { schema: stepFileParamSchema, type: 'params' };

export const FORM_NON_TEXT_MAX_CHARS = 25;

export const formDataSchema = z
    .array(
        z.object({
            label: z.string().min(1).max(50),
            data: z.union([
                z.string().max(FORM_TEXT_MAX_CHARS),
                z.array(z.string().max(500)).max(20),
                z.array(chainlistFileSchema).max(20),
            ]),
        }),
    )
    .min(1)
    .max(20);
export const iPublicRowCreate: ValidationSchema = { schema: formDataSchema, type: 'body' };

const rowParamSchema = z.object({ project_id: z.string().cuid(), row_id: z.string().cuid() });
export const iRowParam: ValidationSchema = { schema: rowParamSchema, type: 'params' };

const taskParamSchema = z.object({ project_id: z.string().cuid(), task_id: z.string().cuid() });
export const iTaskParam: ValidationSchema = { schema: taskParamSchema, type: 'params' };

const stepUploadParamSchema = z.object({
    project_id: z.string().cuid(),
    blueprint_id: z.string().cuid(),
    row_id: z.string().cuid(),
    step_id: z.string().cuid(),
    type: z.enum(['photo', 'document']),
});
export const iStepUploadParam: ValidationSchema = { schema: stepUploadParamSchema, type: 'params' };

const taskResolveSchema = z.object({
    resolution: z.enum(['COMPLETED', 'CANCELLED']),
    lat: z.number().min(-90).max(90).optional(),
    lng: z.number().min(-180).max(180).optional(),
    city: z.string().max(100).optional(),
    area: z.string().max(100).optional(),
});
export const iTaskResolve: ValidationSchema = { schema: taskResolveSchema, type: 'body' };

const taskChooseDoerSchema = z.discriminatedUnion('choice', [
    z.object({ choice: z.literal('DOER'), employee_id: z.string().cuid() }),
    z.object({ choice: z.literal('EVERYONE') }),
    z.object({ choice: z.literal('SKIP') }),
]);
export const iTaskChooseDoer: ValidationSchema = { schema: taskChooseDoerSchema, type: 'body' };

const taskRemarksSchema = z.object({ remarks: z.string().max(300), expected_remarks: z.string().max(300).nullable() });
export const iTaskRemarks: ValidationSchema = { schema: taskRemarksSchema, type: 'body' };

export type ProjectParam = z.infer<typeof projectParamSchema>;
export type ProjectBlueprintParam = z.infer<typeof projectBlueprintParamSchema>;
export type FormUploadBlueprintParam = z.infer<typeof formUploadBlueprintParamSchema>;
export type BlueprintFileParam = z.infer<typeof blueprintFileParamSchema>;
export type StepFileParam = z.infer<typeof stepFileParamSchema>;
export type FormDataEntry = z.infer<typeof formDataSchema>[number];
export type PublicRowCreateBody = z.infer<typeof formDataSchema>;
export type RowParam = z.infer<typeof rowParamSchema>;
export type TaskParam = z.infer<typeof taskParamSchema>;
export type StepUploadParam = z.infer<typeof stepUploadParamSchema>;
export type TaskResolveBody = z.infer<typeof taskResolveSchema>;
export type TaskChooseDoerBody = z.infer<typeof taskChooseDoerSchema>;
export type TaskRemarksBody = z.infer<typeof taskRemarksSchema>;
