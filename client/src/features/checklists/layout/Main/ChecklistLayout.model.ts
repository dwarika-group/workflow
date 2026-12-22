import { advanceRepeatDay, type Frequency } from '@shared/repeat-day';
import PendingIcon from '@mui/icons-material/PendingTwoTone';
import ChangeCircleIcon from '@mui/icons-material/ChangeCircleTwoTone';
import SwapHorizontalCircleIcon from '@mui/icons-material/SwapHorizontalCircleTwoTone';
import type {
    DelegatedTaskData,
    RepeatingTaskData,
    TaskItemData,
    UnplannedTaskData,
} from 'features/checklists/series/Main/ChecklistItem.types';
import { jsonEqual, replaceByIdStable, restoreById } from 'utils/pagination';
import type { SearchFilters } from 'providers/LayoutProvider';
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
        requiresWrite: true,
        label: 'Delegated',
        kind: 'delegated',
        icon: SwapHorizontalCircleIcon,
        hint: 'Search delegated tasks…',
    },
] as const;

export function previewRepeatingDates(
    startsAt: string,
    today: string,
    frequency: Frequency,
    unavailable: (date: string) => boolean,
): string[] {
    const due = new Date(startsAt);
    const startDay = due.getUTCDate();
    const dueDates = new Set<string>();
    const dateKey = (date: Date) => date.toISOString().slice(0, 10);

    while (dateKey(due) <= today) {
        dueDates.add(dateKey(due));
        advanceRepeatDay(due, frequency, startDay);
    }

    const planned = new Set<string>();
    for (const date of dueDates) {
        const candidate = new Date(date);
        let key = date;
        while (key <= today && unavailable(key)) {
            candidate.setUTCDate(candidate.getUTCDate() + 1);
            key = dateKey(candidate);
        }
        if (key <= today && (key === date || !dueDates.has(key))) planned.add(key);
    }

    return [...planned];
}

export function orderChecklistTasks(tasks: TaskItemData[], { order }: Pick<SearchFilters, 'order'>): TaskItemData[] {
    const direction = order === 'OLDEST' ? 1 : -1;
    return [...tasks].sort((a, b) => {
        const dateOrder = a.planned_at.slice(0, 10).localeCompare(b.planned_at.slice(0, 10));
        const idOrder = a.id < b.id ? -1 : a.id > b.id ? 1 : 0;
        return direction * (dateOrder || idOrder);
    });
}

export function replaceChecklistPage<T extends TaskItemData>(
    current: T[],
    incoming: T[],
    arrivals: ReadonlySet<string>,
    pendingIds: readonly string[],
): T[] {
    const received = new Set(incoming.map(({ id }) => id));
    return [
        ...replaceByIdStable(current, incoming, jsonEqual),
        ...current.filter(({ id }) => !received.has(id) && (arrivals.has(id) || pendingIds.includes(id))),
    ];
}

type SearchedTasks = Partial<Record<keyof SearchResults, TaskItemData>>;

export interface ChecklistTaskSnapshot {
    unplanned?: UnplannedTaskData;
    delegated?: DelegatedTaskData;
    repeating?: RepeatingTaskData;
    searchTerm?: string;
    searched: SearchedTasks;
}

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

export function completeSearchedTask(
    results: SearchResults,
    id: string,
    completedAt: string,
    isSelf: boolean,
): SearchResults {
    const complete = (task: TaskItemData) =>
        task.id === id
            ? { ...task, completed_at: completedAt, verified_at: isSelf ? completedAt : task.verified_at }
            : task;

    return {
        unplanned: { ...results.unplanned, tasks: results.unplanned.tasks.map(complete) },
        delegated: { ...results.delegated, tasks: results.delegated.tasks.map(complete) },
        repeating: { ...results.repeating, tasks: results.repeating.tasks.map(complete) },
    };
}

export interface SearchHold {
    term: string;
    match: (task: TaskItemData) => boolean;
    tasks: Record<keyof SearchResults, TaskItemData[]>;
}

export const heldSearchTasks = (results: SearchResults, match: SearchHold['match']): SearchHold['tasks'] => ({
    unplanned: results.unplanned.tasks.filter(match),
    repeating: results.repeating.tasks.filter(match),
    delegated: results.delegated.tasks.filter(match),
});

export function withHeldSearchTasks(
    incoming: TaskItemData[],
    holds: { match: SearchHold['match']; tasks: TaskItemData[] }[],
): TaskItemData[] {
    if (holds.length === 0) return incoming;
    const fresh = incoming.filter((task) => !holds.some((hold) => hold.match(task)));
    const held = holds.flatMap((hold) => hold.tasks.filter(hold.match));
    return [...new Map([...fresh, ...held].map((task) => [task.id, task])).values()];
}
