import { api, apiCall, apiUpload, endpointPath, ApiEndpoint, throwOnFailure } from 'services/apiClient';
import { formPasswordHeaders } from 'features/chainlists/shared/utility/formPassword';
import type { FormFieldConfig } from 'features/chainlists/shared/series/BlueprintItem.types';
import { cacheProtectedBlob, evictProtectedBlob } from 'hooks/useProtectedFile';
import type { TaskRow, NewRowEvent } from 'features/chainlists/timeline/series/TimelineView.types';
import type { TaskAttachment, PointResolution, DoerChoice } from 'features/chainlists/shared/series/Task.types';
import type { ChainlistFormSetting, ChainlistProjectData } from 'features/chainlists/shared/series/ProjectItem.types';

type AttachmentType = 'photo' | 'document';

interface TaskResolveResponse {
    tasks: TaskRow['points'];
    newRows: NewRowEvent[];
    modifiedRow: NewRowEvent | null;
}

interface TaskFilesResponse {
    task: TaskRow['points'][number];
}

interface RowModifyResponse {
    row: TaskRow;
}

interface FormUploadResponse {
    urls: string[];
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

    async getFormLimitDefaults(projectId: string, blueprintId: string): Promise<number> {
        const res = await apiCall<{ next_serial_number: number }>(ApiEndpoint.chainlist.formLimitDefaults, {
            params: { projectId, blueprintId },
        });
        if (!res.success || !res.data) throwOnFailure(res, 'Failed to load the next serial number');
        return res.data.next_serial_number;
    },

    async updateProjectFormSetting(
        projectId: string,
        formSetting: Omit<ChainlistFormSetting, 'setting_password_protect_form'> & {
            setting_password_protect_form?: string | null;
        },
        blueprintId?: string,
    ): Promise<ChainlistProjectData> {
        const res = await apiCall<ChainlistProjectData>(ApiEndpoint.chainlist.formSetting, {
            body: { ...formSetting, blueprint_id: blueprintId },
            params: { projectId },
            queueOnOffline: true,
        });
        if (!res.success || !res.data) throwOnFailure(res, 'Failed to update form setting');
        return res.data;
    },

    async uploadFormFiles(
        projectId: string,
        blueprintId: string,
        files: File[],
        type: AttachmentType,
        ownerId?: string | null,
        password: string | null = null,
    ): Promise<string[]> {
        const form = new FormData();
        files.forEach((file) => form.append('files', file));
        const res = await apiUpload<FormUploadResponse>(
            ApiEndpoint.chainlist.formUpload,
            form,
            { projectId, blueprintId, type },
            true,
            formPasswordHeaders(password),
        );
        if (!res.success || !res.data) throwOnFailure(res, 'Failed to upload files');
        res.data.urls.forEach((url, i) => cacheProtectedBlob(url, files[i], ownerId));
        return res.data.urls;
    },

    async removeRowAttachment(
        projectId: string,
        rowId: string,
        type: AttachmentType,
        url: string,
        ownerId?: string | null,
    ): Promise<TaskRow> {
        const res = await apiCall<RowModifyResponse>(ApiEndpoint.chainlist.rowFileRemove, {
            params: { projectId, rowId, type },
            query: { url },
            queueOnOffline: true,
        });
        if (!res.success || !res.data) throwOnFailure(res, 'Failed to remove file');
        evictProtectedBlob(url, ownerId);
        return res.data.row;
    },

    async resolveTask(
        projectId: string,
        taskId: string,
        resolution: PointResolution,
        lat?: number,
        lng?: number,
    ): Promise<TaskResolveResponse> {
        const res = await apiCall<TaskResolveResponse>(ApiEndpoint.chainlist.taskAction, {
            body: { resolution, lat, lng },
            params: { projectId, taskId },
            queueOnOffline: true,
        });
        if (!res.success || !res.data) throwOnFailure(res, 'Failed to resolve task');
        return res.data;
    },

    async chooseTaskDoer(projectId: string, taskId: string, doerChoice: DoerChoice): Promise<TaskResolveResponse> {
        const res = await apiCall<TaskResolveResponse>(ApiEndpoint.chainlist.taskDoer, {
            body: doerChoice,
            params: { projectId, taskId },
            queueOnOffline: true,
        });
        if (!res.success || !res.data) throwOnFailure(res, 'Failed to assign doer');
        return res.data;
    },

    async updateTaskRemarks(projectId: string, taskId: string, remarks: string): Promise<TaskRow['points'][number]> {
        const res = await apiCall<TaskFilesResponse>(ApiEndpoint.chainlist.taskRemarks, {
            body: { remarks },
            params: { projectId, taskId },
            queueOnOffline: true,
        });
        if (!res.success || !res.data) throwOnFailure(res, 'Failed to save remarks');
        return res.data.task;
    },

    async addTaskAttachments(
        projectId: string,
        taskId: string,
        files: File[],
        type: AttachmentType,
        ownerId?: string | null,
    ): Promise<TaskRow['points'][number]> {
        const form = new FormData();
        files.forEach((file) => form.append('files', file));
        const res = await apiUpload<TaskFilesResponse>(ApiEndpoint.chainlist.taskUpload, form, {
            projectId,
            taskId,
            type,
        });
        if (!res.success || !res.data) throwOnFailure(res, 'Failed to upload files');
        const uploaded = res.data.task.attachments.filter(
            (a): a is Extract<TaskAttachment, { type: 'photo' | 'document' }> => a.type === type,
        );
        uploaded.slice(-files.length).forEach((attachment, i) => cacheProtectedBlob(attachment.url, files[i], ownerId));
        return res.data.task;
    },

    async uploadTaskFilesGrouped(
        projectId: string,
        taskId: string,
        files: File[],
        ownerId?: string | null,
    ): Promise<TaskRow['points'][number]> {
        const groups = groupFilesByType(files);
        let task: TaskRow['points'][number] | null = null;
        for (const group of groups) {
            task = await ChainlistService.addTaskAttachments(projectId, taskId, group.files, group.type, ownerId);
        }
        if (!task) throw new Error('No files provided');
        return task;
    },

    async removeTaskAttachment(
        projectId: string,
        taskId: string,
        type: AttachmentType,
        url: string,
        ownerId?: string | null,
    ): Promise<TaskRow['points'][number]> {
        const res = await apiCall<TaskFilesResponse>(ApiEndpoint.chainlist.taskFileRemove, {
            params: { projectId, taskId, type },
            query: { url },
            queueOnOffline: true,
        });
        if (!res.success || !res.data) throwOnFailure(res, 'Failed to remove file');
        evictProtectedBlob(url, ownerId);
        return res.data.task;
    },
};

export { inferAttachmentType };
