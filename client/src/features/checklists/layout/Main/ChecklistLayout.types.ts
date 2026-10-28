import type { TaskItemData } from 'features/checklists/series/Main/ChecklistItem.types';

interface SearchTabState {
    tasks: TaskItemData[];
    page: number;
    hasNext: boolean;
}

export interface SearchResults {
    unplanned: SearchTabState;
    repeating: SearchTabState;
    delegated: SearchTabState;
}
