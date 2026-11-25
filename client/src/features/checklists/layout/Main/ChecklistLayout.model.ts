import PendingIcon from '@mui/icons-material/PendingTwoTone';
import ChangeCircleIcon from '@mui/icons-material/ChangeCircleTwoTone';
import SwapHorizontalCircleIcon from '@mui/icons-material/SwapHorizontalCircleTwoTone';
import type {
    DelegatedTaskData,
    RepeatingTaskData,
    TaskItemData,
    UnplannedTaskData,
} from 'features/checklists/series/Main/ChecklistItem.types';
import type { SearchResults } from './ChecklistLayout.types';

export const TABS = [
    { id: 'UNPLANNED', label: 'Unplanned', kind: 'unplanned', icon: PendingIcon, hint: 'Search unplanned tasks…' },
    {
        id: 'REPEATING',
        label: 'Repeating',
        kind: 'repeating',
        icon: ChangeCircleIcon,
        hint: 'Search repeating tasks…',
    },
    {
        id: 'DELEGATED',
        label: 'Delegated',
        kind: 'delegated',
        icon: SwapHorizontalCircleIcon,
        hint: 'Search delegated tasks…',
    },
] as const;

export function sortChecklistByPlannedDate<T extends { id: string; planned_at: string }>(tasks: T[]): T[] {
    return [...tasks].sort((a, b) => a.planned_at.localeCompare(b.planned_at) || a.id.localeCompare(b.id));
}

type SearchedTasks = Partial<Record<keyof SearchResults, TaskItemData>>;

export interface ChecklistTaskSnapshot {
    unplanned?: UnplannedTaskData;
    delegated?: DelegatedTaskData;
    repeating?: RepeatingTaskData;
    searched: SearchedTasks;
}

export const restoreById = <T extends { id: string }>(list: T[], original: T | undefined): T[] => {
    if (!original) return list;
    return list.some((item) => item.id === original.id)
        ? list.map((item) => (item.id === original.id ? original : item))
        : [original, ...list];
};

export const findSearchedTask = (results: SearchResults, id: string): SearchedTasks => ({
    unplanned: results.unplanned.tasks.find((task) => task.id === id),
    delegated: results.delegated.tasks.find((task) => task.id === id),
    repeating: results.repeating.tasks.find((task) => task.id === id),
});

export const restoreSearchedTask = (results: SearchResults, searched: SearchedTasks): SearchResults => ({
    unplanned: { ...results.unplanned, tasks: restoreById(results.unplanned.tasks, searched.unplanned) },
    delegated: { ...results.delegated, tasks: restoreById(results.delegated.tasks, searched.delegated) },
    repeating: { ...results.repeating, tasks: restoreById(results.repeating.tasks, searched.repeating) },
});
