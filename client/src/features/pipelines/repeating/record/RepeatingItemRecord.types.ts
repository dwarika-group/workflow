import type { PipelineRepeatingData } from 'features/pipelines/repeating/series/RepeatingItem.types';

export interface RepeatingItemRecordProps {
    items: PipelineRepeatingData[];
    canWrite?: boolean;
    pendingIds: Set<string>;
    onPreview: (id: string) => void;
    onDiscontinue: (id: string) => void;
    hasNextPage?: boolean;
    onReachedEnd?: () => Promise<void> | void;
}
