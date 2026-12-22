import type { ClosureItem } from 'features/timetables/shared/utility/types';

export interface OfficeItemRecordProps {
    items: ClosureItem[];
    canWrite: boolean;
    resetKey?: string;
    onModify: (id: string) => void;
    onRemove: (id: string) => void;
    pendingAddIds?: Set<string>;
}
