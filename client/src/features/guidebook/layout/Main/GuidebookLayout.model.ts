import LocalLibraryTwoToneIcon from '@mui/icons-material/LocalLibraryTwoTone';
import CategoryTwoToneIcon from '@mui/icons-material/CategoryTwoTone';
import HistoryEduTwoToneIcon from '@mui/icons-material/HistoryEduTwoTone';
import dayjs from 'utils/dayjs';
import type { Permission } from 'providers/AuthProvider';
import { hasModuleAccess } from 'providers/AuthProvider';
import type { GuidebookItemData } from 'features/guidebook/series/Main';
import indexData from 'features/guidebook/content/index';

export const GRID_MIN = 385;

export const TABS = [
    { id: 'BASICS', label: 'Basics', icon: LocalLibraryTwoToneIcon, type: 'basics' },
    { id: 'OTHERS', label: 'Others', icon: CategoryTwoToneIcon, type: 'others' },
    { id: 'CHANGELOG', label: 'Changelog', icon: HistoryEduTwoToneIcon, type: 'changelog' },
] as const;

export const rawModules = import.meta.glob('../../content/*.md', {
    query: '?raw',
    import: 'default',
}) as Record<string, () => Promise<string>>;

export function buildGuides(permissions?: Permission[]): GuidebookItemData[] {
    return indexData
        .filter((entry) => hasModuleAccess(permissions, entry.permission))
        .map((entry) => {
            const [dd, mm, yyyy] = entry.date.split('-');
            const dateLabel = dayjs(`${yyyy}-${mm.padStart(2, '0')}-${dd.padStart(2, '0')}`).format('ddd MMM D, YYYY');
            return {
                key: entry.key,
                title: entry.title,
                description: entry.description,
                dateLabel,
                chapterCount: entry.chapters,
                type: entry.type,
            };
        });
}
