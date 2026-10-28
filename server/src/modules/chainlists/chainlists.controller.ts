import type { Request, Response } from 'express';
import { sendSuccess } from 'util/response.util';
import { emitToAll } from 'core/emitter';
import { resolveChainlistFile } from 'util/storage.util';
import { sendStoredFile } from 'util/file.util';
import type {
    ProjectParam,
    ProjectBlueprintParam,
    FormUploadBlueprintParam,
    RowAttachmentParam,
    TaskParam,
    TaskAttachmentParam,
    FormAttachmentFileParam,
    TaskAttachmentFileParam,
    AttachmentRemoveQuery,
    TaskResolveBody,
    TaskChooseDoerBody,
    TaskRemarksBody,
    ProjectFormSettingUpdateBody,
    PublicRowCreateBody,
} from './chainlists.validation';
import type { ShapedNewRow, ShapedRow, ShapedTask } from './timeline/timeline.types';
import { broadcastNewWorkspaceTasks } from './workspace/workspace.service';
import {
    fetchPublicForm,
    addTimelineRow,
    uploadPublicFormFiles,
    setProjectFormSetting,
    removeRowAttachment,
    resolveTaskSubmission,
    assignTaskDoer,
    updateTaskRemarks,
    addTaskAttachments,
    removeTaskAttachment,
} from './chainlists.service';

const emitNewWorkspaceTasks = (row: ShapedRow) => {
    void broadcastNewWorkspaceTasks(
        row.points.filter((p) => p.planned_at !== null && p.resolution === null).map((p) => p.id),
    );
};

const emitNewRows = (newRows: ShapedNewRow[] | undefined) => {
    (newRows ?? []).forEach(({ project_id, blueprint_id, row }) => {
        emitToAll('chainlists:timeline:row:create', { project_id, blueprint_id, row });
        emitNewWorkspaceTasks(row);
    });
};

const emitUpdatedTasks = (project_id: string, tasks: ShapedTask[] | undefined) => {
    if (tasks && tasks.length > 0) emitToAll('chainlists:timeline:task:resolve', { project_id, tasks });
};

export const getPublicForm = async (req: Request, res: Response) => {
    const { project_id, blueprint_id } = req.params as unknown as ProjectBlueprintParam;
    const form = await fetchPublicForm(project_id, blueprint_id);
    return sendSuccess(res).data(form).send();
};

export const submitPublicForm = async (req: Request, res: Response) => {
    const { project_id: projectId, blueprint_id: blueprintId } = req.params as unknown as ProjectBlueprintParam;
    const items = req.body as PublicRowCreateBody;
    const { project_id, blueprint_id, row, newRows, updatedTasks } = await addTimelineRow(
        projectId,
        items,
        blueprintId,
    );
    emitToAll('chainlists:timeline:row:create', { project_id, blueprint_id, row });
    emitNewWorkspaceTasks(row);
    emitNewRows(newRows);
    emitUpdatedTasks(project_id, updatedTasks);
    return sendSuccess(res).message('Form submitted.').data({ row, newRows, updatedTasks }).code(201).send();
};

export const uploadPublicFormFilesController = async (req: Request, res: Response) => {
    const { project_id, blueprint_id, type } = req.params as unknown as FormUploadBlueprintParam;
    const { urls } = await uploadPublicFormFiles(
        project_id,
        req.files as Express.Multer.File[] | undefined,
        type,
        blueprint_id,
    );
    return sendSuccess(res)
        .message(type === 'document' ? 'Documents uploaded.' : 'Photos uploaded.')
        .data({ urls })
        .send();
};

export const updateProjectFormSetting = async (req: Request, res: Response) => {
    const { project_id } = req.params as unknown as ProjectParam;
    const { blueprint_id, ...settings } = req.body as ProjectFormSettingUpdateBody;
    const { project, blueprint_id: targetBlueprintId } = await setProjectFormSetting(
        project_id,
        settings,
        req.isWrite,
        req.user!.id,
        blueprint_id ?? null,
    );
    emitToAll('chainlists:project:form-setting:modify', {
        project_id,
        blueprint_id: targetBlueprintId,
        ...settings,
    });
    if (targetBlueprintId === project.blueprint.id) {
        const { broadcastProjectUpdate } = require('modules/pipelines/projects/projects.service') as {
            broadcastProjectUpdate: (id: string) => Promise<void>;
        };
        await broadcastProjectUpdate(project_id);
    }
    return sendSuccess(res).message('Form setting updated.').data(project).send();
};

export const removeRowAttachmentController = async (req: Request, res: Response) => {
    const { row_id, type } = req.params as unknown as RowAttachmentParam;
    const { url } = req.query as unknown as AttachmentRemoveQuery;
    const { project_id, blueprint_id, row } = await removeRowAttachment(row_id, type, url);
    emitToAll('chainlists:timeline:row:modify', { project_id, blueprint_id, row });
    return sendSuccess(res).message('File removed.').data({ row }).send();
};

export const resolveTask = async (req: Request, res: Response) => {
    const { task_id } = req.params as unknown as TaskParam;
    const { resolution, lat, lng } = req.body as TaskResolveBody;
    const { project_id, tasks, newRows, modifiedRow } = await resolveTaskSubmission(
        task_id,
        resolution,
        req.user!.id,
        lat,
        lng,
    );
    emitNewRows(newRows);
    if (tasks.length > 0) emitToAll('chainlists:timeline:task:resolve', { project_id, tasks });
    if (modifiedRow) emitToAll('chainlists:timeline:row:modify', modifiedRow);
    return sendSuccess(res).message('Task resolved.').data({ tasks, newRows, modifiedRow }).send();
};

export const chooseTaskDoer = async (req: Request, res: Response) => {
    const { task_id } = req.params as unknown as TaskParam;
    const { employee_id } = req.body as TaskChooseDoerBody;
    const { project_id, tasks, newRows, modifiedRow } = await assignTaskDoer(task_id, employee_id, req.user!.id);
    emitNewRows(newRows);
    if (tasks.length > 0) emitToAll('chainlists:timeline:task:resolve', { project_id, tasks });
    if (modifiedRow) emitToAll('chainlists:timeline:row:modify', modifiedRow);
    return sendSuccess(res).message('Doer assigned.').data({ tasks, newRows, modifiedRow }).send();
};

export const updateTaskRemarksController = async (req: Request, res: Response) => {
    const { task_id } = req.params as unknown as TaskParam;
    const { remarks } = req.body as TaskRemarksBody;
    const { project_id, task } = await updateTaskRemarks(task_id, remarks, req.user!.id);
    emitToAll('chainlists:timeline:task:resolve', { project_id, tasks: [task] });
    return sendSuccess(res).message('Remarks saved.').data({ task }).send();
};

export const addTaskAttachmentsController = async (req: Request, res: Response) => {
    const { task_id, type } = req.params as unknown as TaskAttachmentParam;
    const { project_id, task } = await addTaskAttachments(
        task_id,
        req.files as Express.Multer.File[] | undefined,
        type,
        req.user!.id,
    );
    emitToAll('chainlists:timeline:task:resolve', { project_id, tasks: [task] });
    return sendSuccess(res)
        .message(type === 'document' ? 'Documents uploaded.' : 'Photos uploaded.')
        .data({ task })
        .send();
};

export const removeTaskAttachmentController = async (req: Request, res: Response) => {
    const { task_id, type } = req.params as unknown as TaskAttachmentParam;
    const { url } = req.query as unknown as AttachmentRemoveQuery;
    const { project_id, task } = await removeTaskAttachment(task_id, type, url);
    emitToAll('chainlists:timeline:task:resolve', { project_id, tasks: [task] });
    return sendSuccess(res).message('File removed.').data({ task }).send();
};

export const showFormAttachment = (req: Request, res: Response) => {
    const { type, filename } = req.params as unknown as FormAttachmentFileParam;
    return sendStoredFile(res, resolveChainlistFile('form', type, filename));
};

export const showTaskAttachment = (req: Request, res: Response) => {
    const { type, filename } = req.params as unknown as TaskAttachmentFileParam;
    return sendStoredFile(res, resolveChainlistFile('task', type, filename));
};
