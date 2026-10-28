import type { PipelineProjectData } from 'features/pipelines/projects/series/ProjectItem.types';
import type { PipelineBlueprintData } from 'features/pipelines/blueprints/series/BlueprintItem.types';
import type { PipelineRepeatingData } from 'features/pipelines/repeating/series/RepeatingItem.types';

export interface StepDialogContext {
    blueprintId: string;
    stepId: string | null;
}

export type StepDialogMode = 'edit' | 'view';

export type DialogFormType = 'create' | 'modify';

export interface ProjectSearchState {
    projects: PipelineProjectData[];
    page: number;
    hasNext: boolean;
}

export type BlueprintSearchState = PipelineBlueprintData[];

export interface RepeatingSearchState {
    repeating: PipelineRepeatingData[];
    page: number;
    hasNext: boolean;
}
