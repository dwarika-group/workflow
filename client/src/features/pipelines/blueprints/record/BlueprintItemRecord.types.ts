import type { PipelineBlueprintData, PipelineStep } from 'features/pipelines/blueprints/series/BlueprintItem.types';

export interface BlueprintItemRecordProps {
    items: PipelineBlueprintData[];
    blueprints: PipelineBlueprintData[];
    canWrite?: boolean;
    hasNextPage?: boolean;
    onLoadMore?: () => Promise<void>;
    onModify: (id: string) => void;
    onModifyForm: (id: string) => void;
    onRemove: (id: string) => void;
    onExport: (id: string) => void;
    onAddStep: (blueprintId: string) => void;
    onAddLinkStep: (blueprintId: string) => void;
    onModifyStep: (blueprintId: string, step: PipelineStep) => void;
    onPreviewStep: (blueprintId: string, step: PipelineStep) => void;
    onRemoveStep: (blueprintId: string, stepId: string) => void;
    onSwapSteps: (blueprintId: string, stepAId: string, stepBId: string) => void;
    onMoveSteps: (blueprintId: string, stepAId: string, stepBId: string) => void;
    pendingIds?: Set<string>;
    pendingFormIds?: Set<string>;
    pendingProjectBlueprintIds?: Set<string>;
}
