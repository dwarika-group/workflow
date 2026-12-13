import type { PipelineProjectData } from 'features/pipelines/projects/series/ProjectItem.types';

export interface ProjectItemRecordProps {
    items: PipelineProjectData[];
    canWrite?: boolean;
    onModify: (id: string) => void;
    onFormSettings: (project: PipelineProjectData, blueprintId: string) => void;
    onRemove: (id: string) => void;
    hasNextPage?: boolean;
    onReachedEnd?: () => Promise<void> | void;
    pendingIds?: Set<string>;
}
