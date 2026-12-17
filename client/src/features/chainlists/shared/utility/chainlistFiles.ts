import { chainlistFileUrl, isChainlistFile } from 'utils/attachmentUrl';
import type { ChainlistFile } from 'utils/attachmentUrl';
import type { RowFormField, TaskAttachment } from 'features/chainlists/shared/series/Task.types';

export interface ChainlistFileLocation {
    projectId: string;
    blueprintId: string;
    stepId?: string | null;
}

interface TaskFiles {
    blueprint_id: string;
    step_id: string;
    attachments: TaskAttachment[];
}

export const isFormFileField = (field: RowFormField): boolean => field.type === 'photos' || field.type === 'documents';

export const formFileValues = (fields: RowFormField[]): (string | ChainlistFile)[] =>
    fields.flatMap((field) => (isFormFileField(field) && Array.isArray(field.data) ? field.data : []));

export const collectFormFileUrls = (location: ChainlistFileLocation, fields: RowFormField[]): string[] =>
    formFileValues(fields)
        .filter(isChainlistFile)
        .map((file) => chainlistFileUrl(location, file));

export const taskFileLocation = (projectId: string, task: { blueprint_id: string; step_id: string }) => ({
    projectId,
    blueprintId: task.blueprint_id,
    stepId: task.step_id,
});

export const collectTaskFileUrls = (projectId: string, task: TaskFiles): string[] =>
    task.attachments.filter(isChainlistFile).map((file) => chainlistFileUrl(taskFileLocation(projectId, task), file));

export const isSameChainlistFile = (value: unknown, file: ChainlistFile): boolean =>
    isChainlistFile(value) && value.type === file.type && value.name === file.name;

export const formDataHasFile = (fields: RowFormField[], file: ChainlistFile): boolean =>
    formFileValues(fields).some((value) => isSameChainlistFile(value, file));
