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
    sharedIds: file.shared_ids,
});

export const isShareDraftEdited = (draft: ShareDialogDraft, baseline: ShareDialogDraft): boolean =>
    draft.isPublic !== baseline.isPublic ||
    draft.sharedIds.length !== baseline.sharedIds.length ||
    draft.sharedIds.some((id) => !baseline.sharedIds.includes(id));

export const shareOptions = (employees: Employee[], file: StorageFileData): Employee[] =>
    employees.filter(
        (employee) =>
            !employee.is_deleted &&
            (hasModuleAccess(employee.permissions, 'STORAGE') || file.shared_ids.includes(employee.id)),
    );

export const selectedEmployees = (
    sharedIds: readonly string[],
    getEmployeeById: (id: string) => Employee | undefined,
): Employee[] =>
    sharedIds
        .map((id) => getEmployeeById(id))
        .filter((employee): employee is Employee => !!employee && !employee.is_deleted);
