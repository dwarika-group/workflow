import HomeIcon from '@mui/icons-material/HomeTwoTone';
import SharedIcon from '@mui/icons-material/FolderSharedTwoTone';
import type { SharedStorageFileData, StorageItemData } from 'features/storage/series/Main/StorageItem.types';
import type { StorageSummary } from 'providers/AuthProvider';
import type { Employee } from 'providers/EmployeeProvider';
import type { TimeFilters } from 'providers/LayoutProvider';
import { API_ORIGIN } from 'services/apiOrigin';
import { storageFileUrl } from 'utils/attachmentUrl';
import dayjs from 'utils/dayjs';
import { matchesSearch } from 'utils/searchKeywords';

export const TABS = [
    { id: 'HOME', label: 'Home', icon: HomeIcon, noun: 'file', hint: 'Search files…' },
    { id: 'SHARED', label: 'Shared', icon: SharedIcon, noun: 'shared file', hint: 'Search shared files…' },
] as const;

export type StorageTabId = (typeof TABS)[number]['id'];

export const API_TAB_KEY: Record<StorageTabId, 'home' | 'shared'> = {
    HOME: 'home',
    SHARED: 'shared',
};

export const isSharedStorageFile = (item: StorageItemData): item is SharedStorageFileData => 'suspended' in item;

export const storageStatusLabel = (item: StorageItemData): 'Private' | 'Shared' | 'Unavailable' => {
    if (isSharedStorageFile(item)) return item.suspended ? 'Unavailable' : 'Shared';
    return item.public || item.shared_ids.length ? 'Shared' : 'Private';
};

export const storageFileLink = (fileId: string): string =>
    `${API_ORIGIN || window.location.origin}${storageFileUrl(fileId)}`;

const personFields = (employee: Employee | undefined) =>
    employee ? [employee.name, employee.designation, employee.department] : [];

export function matchesStorageFile(
    item: StorageItemData,
    keywords: readonly string[],
    getEmployeeById: (id: string) => Employee | undefined,
): boolean {
    const shared = isSharedStorageFile(item);
    const people = shared
        ? personFields(getEmployeeById(item.employee_id))
        : item.shared_ids.flatMap((id) => personFields(getEmployeeById(id)));
    const labels = shared ? ['Shared'] : [storageStatusLabel(item)];
    return matchesSearch(
        keywords,
        item.name,
        item.mime,
        dayjs(item.created_at).format('dddd MMMM D YYYY M MM'),
        ...people,
        ...labels,
    );
}

export function orderStorageFiles(items: StorageItemData[], { order }: TimeFilters): StorageItemData[] {
    const byId = new Map(items.map((item) => [item.id, item]));
    const date = ({ created_at }: StorageItemData) => Date.parse(created_at);
    const direction = order === 'OLD' ? 1 : -1;
    return [...byId.values()].sort((a, b) => direction * (date(a) - date(b) || a.id.localeCompare(b.id)));
}

export const adjustStorageSummary = (summary: StorageSummary, delta: number): StorageSummary => {
    const used = Math.max(summary.used + delta, 0);
    return { ...summary, used, left: Math.max(summary.limit - used, 0) };
};
