import type { RowMenuState } from 'components';
import type { TaskItemData } from 'features/checklists/series/Main/ChecklistItem.types';

export interface ChecklistItemRecordProps {
    items: TaskItemData[];
    currentUserId: string;
    disabledIds: Set<string>;
    pendingAddIds: Set<string>;
    hasFab?: boolean;
    hasNextPage?: boolean;
    onReachedEnd?: () => Promise<void> | void;
    onCheckAction: (id: string) => void;
    onMenuAction: (payload: MenuActionPayload) => void;
}

export interface MenuActionPayload {
    id: string;
    type: 'postpone' | 'withdraw' | 'discontinue' | 'revision';
    date?: string;
}

export interface MenuState extends RowMenuState {
    kind: string;
    isSelfAssigned: boolean;
    isIntermediate: boolean;
    repeatingId?: string;
}
