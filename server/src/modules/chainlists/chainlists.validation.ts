import { z } from 'zod';
import type { ValidationSchema } from 'middleware/validation.middleware';
import { FORM_TEXT_MAX_CHARS } from 'modules/pipelines/blueprints/blueprints.constants';
import { FORM_PASSWORD_MAX_CHARS, FORM_PASSWORD_MIN_CHARS, FORM_PASSWORD_PATTERN } from './timeline/timeline.constants';

const attachmentFilename = z.string().regex(/^\d{26}\.(webp|pdf)$/);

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

const formAttachmentFileParamSchema = z.object({
    project_id: z.string().cuid(),
    type: z.enum(['photo', 'document']),
    filename: attachmentFilename,
});

const formAttachmentBlueprintFileParamSchema = z.object({
    project_id: z.string().cuid(),
    blueprint_id: z.string().cuid(),
    type: z.enum(['photo', 'document']),
    filename: attachmentFilename,
});
export const iFormAttachmentBlueprintFileParam: ValidationSchema = {
    schema: formAttachmentBlueprintFileParamSchema,
    type: 'params',
};

export const FORM_NON_TEXT_MAX_CHARS = 25;

export const formDataSchema = z
    .array(
        z.object({
            label: z.string().min(1).max(50),
            data: z.union([z.string().max(FORM_TEXT_MAX_CHARS), z.array(z.string().max(500)).max(20)]),
        }),
    )
    .min(1)
    .max(20);
export const iPublicRowCreate: ValidationSchema = { schema: formDataSchema, type: 'body' };

const projectFormSettingUpdateSchema = z.object({
    setting_internal_form_enabled: z.boolean(),
    setting_external_form_enabled: z.boolean(),
    setting_password_protect_form: z
        .string()
        .min(FORM_PASSWORD_MIN_CHARS)
        .max(FORM_PASSWORD_MAX_CHARS)
        .regex(FORM_PASSWORD_PATTERN, 'Password has invalid characters.')
        .nullable()
        .optional(),
    serial_number_limit: z.number().int().min(1).max(999999).nullable().optional(),
    response_deadline: z.iso.date().nullable().optional(),
    blueprint_id: z.string().cuid().optional(),
});
export const iProjectFormSettingUpdate: ValidationSchema = { schema: projectFormSettingUpdateSchema, type: 'body' };

const rowParamSchema = z.object({ project_id: z.string().cuid(), row_id: z.string().cuid() });
export const iRowParam: ValidationSchema = { schema: rowParamSchema, type: 'params' };

const rowAttachmentParamSchema = z.object({
    project_id: z.string().cuid(),
    row_id: z.string().cuid(),
    type: z.enum(['photo', 'document']),
});
export const iRowAttachmentParam: ValidationSchema = { schema: rowAttachmentParamSchema, type: 'params' };

const taskParamSchema = z.object({ project_id: z.string().cuid(), task_id: z.string().cuid() });
export const iTaskParam: ValidationSchema = { schema: taskParamSchema, type: 'params' };

const taskAttachmentParamSchema = z.object({
    project_id: z.string().cuid(),
    task_id: z.string().cuid(),
    type: z.enum(['photo', 'document']),
});
export const iTaskAttachmentParam: ValidationSchema = { schema: taskAttachmentParamSchema, type: 'params' };

const taskAttachmentFileParamSchema = z.object({
    project_id: z.string().cuid(),
    task_id: z.string().cuid(),
    type: z.enum(['photo', 'document']),
    filename: attachmentFilename,
});
export const iTaskAttachmentFileParam: ValidationSchema = { schema: taskAttachmentFileParamSchema, type: 'params' };

const attachmentRemoveSchema = z.object({ url: z.string().min(1) });
export const iAttachmentRemove: ValidationSchema = { schema: attachmentRemoveSchema, type: 'query' };

const taskResolveSchema = z.object({
    resolution: z.enum(['COMPLETED', 'CANCELLED']),
    lat: z.number().min(-90).max(90).optional(),
    lng: z.number().min(-180).max(180).optional(),
});
export const iTaskResolve: ValidationSchema = { schema: taskResolveSchema, type: 'body' };

const taskChooseDoerSchema = z.discriminatedUnion('choice', [
    z.object({ choice: z.literal('DOER'), employee_id: z.string().cuid() }),
    z.object({ choice: z.literal('EVERYONE') }),
    z.object({ choice: z.literal('SKIP') }),
]);
export const iTaskChooseDoer: ValidationSchema = { schema: taskChooseDoerSchema, type: 'body' };

const taskRemarksSchema = z.object({ remarks: z.string().max(300) });
export const iTaskRemarks: ValidationSchema = { schema: taskRemarksSchema, type: 'body' };

export type ProjectParam = z.infer<typeof projectParamSchema>;
export type ProjectBlueprintParam = z.infer<typeof projectBlueprintParamSchema>;
export type FormUploadBlueprintParam = z.infer<typeof formUploadBlueprintParamSchema>;
export type FormAttachmentFileParam = z.infer<typeof formAttachmentFileParamSchema>;
export type FormDataEntry = z.infer<typeof formDataSchema>[number];
export type PublicRowCreateBody = z.infer<typeof formDataSchema>;
export type ProjectFormSettingUpdateBody = z.infer<typeof projectFormSettingUpdateSchema>;
export type RowParam = z.infer<typeof rowParamSchema>;
export type RowAttachmentParam = z.infer<typeof rowAttachmentParamSchema>;
export type TaskParam = z.infer<typeof taskParamSchema>;
export type TaskAttachmentParam = z.infer<typeof taskAttachmentParamSchema>;
export type TaskAttachmentFileParam = z.infer<typeof taskAttachmentFileParamSchema>;
export type AttachmentRemoveQuery = z.infer<typeof attachmentRemoveSchema>;
export type TaskResolveBody = z.infer<typeof taskResolveSchema>;
export type TaskChooseDoerBody = z.infer<typeof taskChooseDoerSchema>;
export type TaskRemarksBody = z.infer<typeof taskRemarksSchema>;
