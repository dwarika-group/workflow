import type { SettingDef } from 'components';
import { hasModuleAccess } from 'providers/AuthProvider';
import type { Employee } from 'providers/EmployeeProvider';
import type { StorageFileData } from 'features/storage/series/Main/StorageItem.types';
import type { ShareDialogDraft } from './ShareDialog.types';

export const SHARE_SETTINGS = [
    {
        key: 'publicLink',
        name: 'Public Link',
        description: 'Anyone with the link can download this file',
    },
] as const satisfies readonly SettingDef[];

export type ShareSettingKey = (typeof SHARE_SETTINGS)[number]['key'];

export const FILE_LINK_LABEL = 'File Link';

export const shareDraftOf = (file: StorageFileData): ShareDialogDraft => ({
    isPublic: file.public,
    recipientIds: file.recipient_ids,
});

export const isShareDraftEdited = (draft: ShareDialogDraft, baseline: ShareDialogDraft): boolean =>
    draft.isPublic !== baseline.isPublic ||
    draft.recipientIds.length !== baseline.recipientIds.length ||
    draft.recipientIds.some((id) => !baseline.recipientIds.includes(id));

export const rebaseShareDraft = (
    draft: ShareDialogDraft,
    previous: ShareDialogDraft,
    incoming: ShareDialogDraft,
): ShareDialogDraft => {
    const removed = previous.recipientIds.filter((id) => !incoming.recipientIds.includes(id));
    const added = incoming.recipientIds.filter((id) => !previous.recipientIds.includes(id));
    const kept = draft.recipientIds.filter((id) => !removed.includes(id));
    return {
        isPublic: draft.isPublic === previous.isPublic ? incoming.isPublic : draft.isPublic,
        recipientIds: [...kept, ...added.filter((id) => !kept.includes(id))],
    };
};

export const shareOptions = (employees: Employee[], file: StorageFileData): Employee[] =>
    employees.filter(
        (employee) =>
            !employee.is_deleted &&
            (hasModuleAccess(employee.permissions, 'STORAGE') || file.recipient_ids.includes(employee.id)),
    );

export const selectedEmployees = (
    recipientIds: readonly string[],
    getEmployeeById: (id: string) => Employee | undefined,
): Employee[] =>
    recipientIds
        .map((id) => getEmployeeById(id))
        .filter((employee): employee is Employee => !!employee && !employee.is_deleted);
