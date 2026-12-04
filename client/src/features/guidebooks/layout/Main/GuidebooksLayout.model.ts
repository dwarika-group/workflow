import LocalLibraryTwoToneIcon from '@mui/icons-material/LocalLibraryTwoTone';
import CategoryTwoToneIcon from '@mui/icons-material/CategoryTwoTone';
import HistoryEduTwoToneIcon from '@mui/icons-material/HistoryEduTwoTone';
import dayjs from 'utils/dayjs';
import type { Permission } from 'providers/AuthProvider';
import { hasModuleAccess } from 'providers/AuthProvider/AuthProvider.model';
import type { GuidebooksItemData } from 'features/guidebooks/series/Main';
import indexData from 'features/guidebooks/assets/index';
import { getGuidebooksSections } from './GuidebooksSections.model';

export const GRID_MIN = 385;

export const TABS = [
    { id: 'BASICS', label: 'Basics', icon: LocalLibraryTwoToneIcon, type: 'basics' },
    { id: 'OTHERS', label: 'Others', icon: CategoryTwoToneIcon, type: 'others' },
    { id: 'CHANGELOG', label: 'Changelog', icon: HistoryEduTwoToneIcon, type: 'changelog' },
] as const;

export const rawModules = import.meta.glob('../../assets/*.md', {
    query: '?raw',
    import: 'default',
}) as Record<string, () => Promise<string>>;

const formatGuideDate = (date: string | null): string => {
    if (!date) return 'Unreleased';
    const [day, month, year] = date.split('-');
    return dayjs(`${year}-${month}-${day}`).format('ddd MMM D, YYYY');
};

export function buildGuides(permissions?: Permission[]): GuidebooksItemData[] {
    return indexData
        .filter((entry) => entry.type !== 'others' || hasModuleAccess(permissions ?? [], entry.permission))
        .map((entry) => {
            return {
                key: entry.key,
                title: entry.title,
                description: entry.description,
                dateLabel: formatGuideDate(entry.date),
                count:
                    entry.type === 'changelog'
                        ? (entry.changes ?? 0)
                        : getGuidebooksSections(entry.key, permissions ?? []).length || 1,
                type: entry.type,
            };
        });
}
