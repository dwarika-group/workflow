import type { Place } from 'utils/geolocation';
import { blueprintFileUrl, stepFileUrl } from 'utils/attachmentUrl';
import type { ChainlistFile } from 'utils/attachmentUrl';
import { api, apiCall, apiUpload, endpointPath, ApiEndpoint, writeResult } from 'services/apiClient';
import { formPasswordHeaders } from 'features/chainlists/shared/utility/formPassword';
import type { FormFieldConfig } from 'features/chainlists/shared/series/BlueprintItem.types';
import { cacheProtectedBlob, evictProtectedBlob } from 'hooks/useProtectedFile';
import type { TaskRow, NewRowEvent } from 'features/chainlists/timeline/series/TimelineView.types';
import type { PointResolution, DoerChoice } from 'features/chainlists/shared/series/Task.types';

type AttachmentType = 'photo' | 'document';

interface TaskResolveResponse {
    tasks: TaskRow['points'];
    newRows: NewRowEvent[];
    modifiedRow: NewRowEvent | null;
}

interface TaskFilesResponse {
    task: TaskRow['points'][number];
}

interface FormUploadResponse {
    files: ChainlistFile[];
}

const inferAttachmentType = (file: File): AttachmentType => (file.type === 'application/pdf' ? 'document' : 'photo');

const groupFilesByType = (files: File[]): { type: AttachmentType; files: File[] }[] => {
    const photos = files.filter((f) => inferAttachmentType(f) === 'photo');
    const documents = files.filter((f) => inferAttachmentType(f) === 'document');
    return [
        ...(photos.length > 0 ? [{ type: 'photo' as const, files: photos }] : []),
        ...(documents.length > 0 ? [{ type: 'document' as const, files: documents }] : []),
    ];
};

export const ChainlistService = {
    getForm(projectId: string, blueprintId: string, password: string | null, passive = false) {
        return api.get<{ form: FormFieldConfig[] }>(
            endpointPath(ApiEndpoint.chainlist.internalFormShow, { projectId, blueprintId }),
            true,
            { ...formPasswordHeaders(password), ...(passive && { 'X-Activity': 'passive' }) },
        );
    },

    async uploadFormFiles(
        projectId: string,
        blueprintId: string,
        files: File[],
        type: AttachmentType,
        ownerId?: string | null,
        password: string | null = null,
    ): Promise<ChainlistFile[] | null> {
        const form = new FormData();
        files.forEach((file) => form.append('files', file));
        const res = await apiUpload<FormUploadResponse>(
            ApiEndpoint.chainlist.formUpload,
            form,
            { projectId, blueprintId, type },
            true,
            formPasswordHeaders(password),
        );
        const uploaded = writeResult(res, 'Failed to upload files')?.files;
        if (!uploaded) return null;
        uploaded.forEach((file, i) =>
            cacheProtectedBlob(blueprintFileUrl(projectId, blueprintId, file), files[i], ownerId),
        );
        return uploaded;
    },

    async removeFormAttachment(
        projectId: string,
        blueprintId: string,
        file: ChainlistFile,
        ownerId?: string | null,
    ): Promise<null | undefined> {
        const res = await apiCall(ApiEndpoint.chainlist.formFileRemove, {
            params: { projectId, blueprintId, type: file.type, filename: file.name },
            queueOnOffline: true,
        });
        const result = writeResult(res, 'Failed to remove file');
        evictProtectedBlob(blueprintFileUrl(projectId, blueprintId, file), ownerId);
        return result === undefined ? undefined : null;
    },

    async resolveTask(
        projectId: string,
        taskId: string,
        resolution: PointResolution,
        place?: Place,
    ): Promise<TaskResolveResponse | null | undefined> {
        const res = await apiCall<TaskResolveResponse>(ApiEndpoint.chainlist.taskAction, {
            body: { resolution, ...place },
            params: { projectId, taskId },
            queueOnOffline: true,
            optimisticIds: [taskId],
        });
        return writeResult(res, 'Failed to resolve task');
    },

    async chooseTaskDoer(
        projectId: string,
        taskId: string,
        doerChoice: DoerChoice,
    ): Promise<TaskResolveResponse | null | undefined> {
        const res = await apiCall<TaskResolveResponse>(ApiEndpoint.chainlist.taskDoer, {
            body: doerChoice,
            params: { projectId, taskId },
            queueOnOffline: true,
            optimisticIds: [taskId],
        });
        return writeResult(res, 'Failed to assign doer');
    },

    async updateTaskRemarks(
        projectId: string,
        taskId: string,
        remarks: string,
        expectedRemarks: string | null,
    ): Promise<TaskRow['points'][number] | null | undefined> {
        const res = await apiCall<TaskFilesResponse>(ApiEndpoint.chainlist.taskRemarks, {
            body: { remarks, expected_remarks: expectedRemarks },
            params: { projectId, taskId },
            queueOnOffline: true,
            optimisticIds: [taskId],
        });
        const result = writeResult(res, 'Failed to save remarks');
        return result && result.task;
    },

    async addTaskAttachments(
        location: StepFileLocation,
        files: File[],
        type: AttachmentType,
        ownerId?: string | null,
    ): Promise<TaskRow['points'][number] | null> {
        const { projectId, blueprintId, rowId, stepId } = location;
        const form = new FormData();
        files.forEach((file) => form.append('files', file));
        const res = await apiUpload<TaskFilesResponse>(ApiEndpoint.chainlist.taskUpload, form, {
            projectId,
            blueprintId,
            rowId,
            stepId,
            type,
        });
        const task = writeResult(res, 'Failed to upload files')?.task;
        if (!task) return null;
        const uploaded = task.attachments.filter((a): a is ChainlistFile => a.type === type);
        uploaded
            .slice(-files.length)
            .forEach((attachment, i) =>
                cacheProtectedBlob(
                    stepFileUrl(projectId, task.blueprint_id, task.step_id, attachment),
                    files[i],
                    ownerId,
                ),
            );
        return task;
    },

    async uploadTaskFilesGrouped(
        location: StepFileLocation,
        files: File[],
        ownerId?: string | null,
    ): Promise<TaskRow['points'][number] | null> {
        const groups = groupFilesByType(files);
        if (!groups.length) throw new Error('No files provided');
        let task: TaskRow['points'][number] | null = null;
        for (const group of groups) {
            task = await ChainlistService.addTaskAttachments(location, group.files, group.type, ownerId);
            if (!task) return null;
        }
        return task;
    },

    async removeTaskAttachment(
        projectId: string,
        task: { id: string; blueprint_id: string; step_id: string },
        file: ChainlistFile,
        ownerId?: string | null,
    ): Promise<null | undefined> {
        const res = await apiCall(ApiEndpoint.chainlist.taskFileRemove, {
            params: {
                projectId,
                blueprintId: task.blueprint_id,
                stepId: task.step_id,
                taskId: task.id,
                type: file.type,
                filename: file.name,
            },
            queueOnOffline: true,
        });
        const result = writeResult(res, 'Failed to remove file');
        evictProtectedBlob(stepFileUrl(projectId, task.blueprint_id, task.step_id, file), ownerId);
        return result === undefined ? undefined : null;
    },
};

export { inferAttachmentType };

export interface StepFileLocation {
    projectId: string;
    blueprintId: string;
    rowId: string;
    stepId: string;
    taskId: string;
}
