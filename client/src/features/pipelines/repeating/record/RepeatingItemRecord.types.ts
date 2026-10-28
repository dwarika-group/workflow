import type { PipelineRepeatingData } from 'features/pipelines/repeating/series/RepeatingItem.types';

export interface RepeatingItemRecordProps {
    items: PipelineRepeatingData[];
    canWrite?: boolean;
    onPreview: (id: string) => Promise<void>;
    onDiscontinue: (id: string) => void;
    hasNextPage?: boolean;
    onReachedEnd?: () => Promise<void> | void;
}
