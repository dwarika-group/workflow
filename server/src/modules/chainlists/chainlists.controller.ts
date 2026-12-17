import { FORM_PASSWORD_HEADER } from 'util/formPassword';
import type { CreateTimelineRowResult } from './timeline/timeline.types';
import type { Request, Response } from 'express';
import { sendSuccess } from 'util/response.util';
import { emitNewRows, emitNewWorkspaceTasks, emitUpdatedTasks } from 'modules/chainlists/timeline/timeline.emit';
import { emitChainlistProjectEvent } from 'modules/chainlists/chainlists.socket';
import { resolveChainlistFile } from 'util/storage.util';
import { sendStoredFile } from 'util/file.util';
import type {
    ProjectBlueprintParam,
    FormUploadBlueprintParam,
    TaskParam,
    StepUploadParam,
    BlueprintFileParam,
    StepFileParam,
    TaskResolveBody,
    TaskChooseDoerBody,
    TaskRemarksBody,
    PublicRowCreateBody,
} from './chainlists.validation';
import {
    fetchPublicForm,
    checkFormEntryLimit,
    addTimelineRow,
    uploadPublicFormFiles,
    removeFormAttachment,
    resolveTaskSubmission,
    assignTaskDoer,
    updateTaskRemarks,
    addStepAttachments,
    removeStepAttachment,
    requireBlueprintStep,
} from './chainlists.service';

export const getPublicForm = async (req: Request, res: Response) => {
    const { project_id, blueprint_id } = req.params as unknown as ProjectBlueprintParam;
    const form = await fetchPublicForm(project_id, blueprint_id, req.get(FORM_PASSWORD_HEADER) || null);
    return sendSuccess(res).data(form).send();
};

export const publishFormSubmission = ({
    project_id,
    blueprint_id,
    row,
    newRows,
    updatedTasks,
}: CreateTimelineRowResult) => {
    void emitChainlistProjectEvent(project_id, 'chainlists:timeline:row:create', { project_id, blueprint_id, row });
    emitNewWorkspaceTasks(row);
    emitNewRows(newRows);
    emitUpdatedTasks(project_id, updatedTasks);
};

export const submitPublicForm = async (req: Request, res: Response) => {
    const { project_id, blueprint_id } = req.params as unknown as ProjectBlueprintParam;
    const result = await addTimelineRow(project_id, req.body as PublicRowCreateBody, blueprint_id);
    publishFormSubmission(result);
    const { row, newRows, updatedTasks } = result;
    return sendSuccess(res).message('Form submitted.').data({ row, newRows, updatedTasks }).code(201).send();
};

export const getInternalForm = async (_req: Request, res: Response) => {
    const project = res.locals.formProject;
    await checkFormEntryLimit(project);
    return sendSuccess(res).data({ form: project.blueprint.form }).send();
};

export const uploadPublicFormFilesController = async (req: Request, res: Response) => {
    const { project_id, blueprint_id, type } = req.params as unknown as FormUploadBlueprintParam;
    const { files } = await uploadPublicFormFiles(
        project_id,
        blueprint_id,
        req.files as Express.Multer.File[] | undefined,
        type,
    );
    return sendSuccess(res)
        .message(type === 'document' ? 'Documents uploaded.' : 'Photos uploaded.')
        .data({ files })
        .code(201)
        .send();
};

export const removeFormAttachmentController = async (req: Request, res: Response) => {
    const { project_id, blueprint_id, type, filename } = req.params as unknown as BlueprintFileParam;
    const rows = await removeFormAttachment(project_id, blueprint_id, type, filename);
    for (const row of rows) {
        void emitChainlistProjectEvent(project_id, 'chainlists:timeline:row:modify', { project_id, blueprint_id, row });
    }
    return res.status(204).end();
};

export const resolveTask = async (req: Request, res: Response) => {
    const { task_id } = req.params as unknown as TaskParam;
    const { resolution, lat, lng, city, area } = req.body as TaskResolveBody;
    const { project_id, tasks, newRows, modifiedRow } = await resolveTaskSubmission(
        task_id,
        resolution,
        req.user!.id,
        lat !== undefined && lng !== undefined ? { lat, lng, city, area } : undefined,
    );
    emitNewRows(newRows);
    if (tasks.length > 0)
        void emitChainlistProjectEvent(project_id, 'chainlists:timeline:task:resolve', { project_id, tasks });
    if (modifiedRow)
        void emitChainlistProjectEvent(modifiedRow.project_id, 'chainlists:timeline:row:modify', modifiedRow);
    return sendSuccess(res).message('Task resolved.').data({ tasks, newRows, modifiedRow }).send();
};

export const chooseTaskDoer = async (req: Request, res: Response) => {
    const { task_id } = req.params as unknown as TaskParam;
    const doerChoice = req.body as TaskChooseDoerBody;
    const { project_id, tasks, newRows, modifiedRow } = await assignTaskDoer(task_id, doerChoice, req.user!.id);
    emitNewRows(newRows);
    if (tasks.length > 0)
        void emitChainlistProjectEvent(project_id, 'chainlists:timeline:task:resolve', { project_id, tasks });
    if (modifiedRow)
        void emitChainlistProjectEvent(modifiedRow.project_id, 'chainlists:timeline:row:modify', modifiedRow);
    return sendSuccess(res).message('Doer assigned.').data({ tasks, newRows, modifiedRow }).send();
};

export const updateTaskRemarksController = async (req: Request, res: Response) => {
    const { task_id } = req.params as unknown as TaskParam;
    const { remarks, expected_remarks } = req.body as TaskRemarksBody;
    const { project_id, task } = await updateTaskRemarks(task_id, remarks, req.user!.id, expected_remarks);
    void emitChainlistProjectEvent(project_id, 'chainlists:timeline:task:resolve', { project_id, tasks: [task] });
    return sendSuccess(res).message('Remarks saved.').data({ task }).send();
};

export const addTaskAttachmentsController = async (req: Request, res: Response) => {
    const { project_id: projectId, blueprint_id, row_id, step_id, type } = req.params as unknown as StepUploadParam;
    const { project_id, task } = await addStepAttachments(
        { projectId, blueprintId: blueprint_id, rowId: row_id, stepId: step_id },
        req.files as Express.Multer.File[] | undefined,
        type,
        req.user!.id,
    );
    void emitChainlistProjectEvent(project_id, 'chainlists:timeline:task:resolve', { project_id, tasks: [task] });
    return sendSuccess(res)
        .message(type === 'document' ? 'Documents uploaded.' : 'Photos uploaded.')
        .data({ task })
        .code(201)
        .send();
};

export const removeTaskAttachmentController = async (req: Request, res: Response) => {
    const { project_id, blueprint_id, step_id, type, filename } = req.params as unknown as StepFileParam;
    const result = await removeStepAttachment(
        { projectId: project_id, blueprintId: blueprint_id, stepId: step_id },
        type,
        filename,
    );
    if (result?.changed) {
        void emitChainlistProjectEvent(project_id, 'chainlists:timeline:task:resolve', {
            project_id,
            tasks: [result.task],
        });
    }
    return res.status(204).end();
};

export const showBlueprintFile = (req: Request, res: Response) => {
    const { project_id, blueprint_id, type, filename } = req.params as unknown as BlueprintFileParam;
    return sendStoredFile(
        res,
        resolveChainlistFile({ projectId: project_id, blueprintId: blueprint_id }, type, filename),
    );
};

export const showStepFile = async (req: Request, res: Response) => {
    const { project_id, blueprint_id, step_id, type, filename } = req.params as unknown as StepFileParam;
    await requireBlueprintStep(blueprint_id, step_id);
    return sendStoredFile(
        res,
        resolveChainlistFile({ projectId: project_id, blueprintId: blueprint_id, stepId: step_id }, type, filename),
    );
};
