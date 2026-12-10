import type { CacheAsideListResult } from 'util/list.util';
import type { shapeStep, shapeBlueprint } from './blueprints.view';
import type { ShapedProject } from 'modules/pipelines/projects/projects.types';

export type {
    BlueprintParam,
    StepParam,
    FormField,
    FormulaField,
    CreateBody,
    UpdateBody,
    FormUpdateBody,
    NormalStepFields,
    LinkStepFields,
    StepCreateBody,
    StepSwapBody,
    StepMoveBody,
    ImportBody,
    ImportBlueprintItem,
    ImportStepItem,
} from './blueprints.validation';

export type ShapedStep = ReturnType<typeof shapeStep>;
export type ShapedBlueprint = ReturnType<typeof shapeBlueprint>;

export interface BlueprintListResult {
    pagination: CacheAsideListResult<ShapedBlueprint>['pagination'];
    blueprints: ShapedBlueprint[];
}
export type BlueprintSearchResult = BlueprintListResult;
export interface RemoveBlueprintResult {
    affectedBlueprints: ShapedBlueprint[];
}

export interface AddStepTaskItem {
    id: string;
    step_id: string;
    blueprint_id: string;
    planned_at: Date | null;
    resolution: null;
    resolved_at: null;
    attachments: never[];
    remarks: null;
    chosen_doer_id: null;
    linked_row_id: null;
    link_serial_number: null;
    link_form_data: null;
    row_id: string;
    project_id: string;
}

export interface AddStepResult {
    step: ShapedStep;
    tasks: AddStepTaskItem[];
    affectedBlueprints: ShapedBlueprint[];
    affectedProjects: ShapedProject[];
}

export interface ModifyStepResult {
    blueprint_id: string;
    step: ShapedStep;
    affectedBlueprints: ShapedBlueprint[];
    affectedProjects: ShapedProject[];
}

export interface RemovedRowRef {
    id: string;
    project_id: string;
    blueprint_id: string;
}

export interface RemoveStepResult {
    blueprint_id: string;
    affectedBlueprints: ShapedBlueprint[];
    affectedProjects: ShapedProject[];
    removedRows: RemovedRowRef[];
}

export interface SwapStepsResult {
    blueprint_id: string;
    steps: ShapedStep[];
}
