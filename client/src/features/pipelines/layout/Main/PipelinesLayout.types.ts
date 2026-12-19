import type { BlueprintDialogPayload } from 'features/pipelines/blueprints/dialog/Blueprint';
import type { StepDialogPayload, StepViewRecord } from 'features/pipelines/blueprints/dialog/Step';
import type { LinkStepDialogPayload } from 'features/pipelines/blueprints/dialog/LinkStep';
import type { ModifyProjectPayload } from 'features/pipelines/projects/dialog/ModifyProject';
import type { ProjectDialogCreatePayload } from 'features/pipelines/projects/dialog/Project';
import type { RepeatingDialogPayload, RepeatingViewRecord } from 'features/pipelines/repeating/dialog/Repeating';
import type { FormFieldConfig } from 'features/chainlists/shared/series/BlueprintItem.types';

export type StepDialogMode = 'edit' | 'view';

export type DialogFormType = 'create' | 'modify';

export interface BlueprintDialogInstance {
    blueprintId: string | null;
    initialData: BlueprintDialogPayload | null;
    forceEnable: boolean;
    serverErrors?: Record<string, string[]>;
}

export interface FormDialogInstance {
    blueprintId: string;
    form: FormFieldConfig[];
    forceEnable: boolean;
}

export interface StepDialogInstance {
    blueprintId: string;
    stepId: string | null;
    mode: StepDialogMode;
    formType: DialogFormType;
    forceEnable: boolean;
    initialData: StepDialogPayload | null;
    viewRecord: StepViewRecord | null;
    isFirstStep: boolean;
    stepNumber: number;
    serverErrors?: Record<string, string[]>;
}

export interface LinkStepDialogInstance {
    blueprintId: string;
    stepId: string | null;
    mode: StepDialogMode;
    formType: DialogFormType;
    forceEnable: boolean;
    initialData: LinkStepDialogPayload | null;
    viewRecord: LinkStepDialogPayload | null;
    stepNumber: number;
    serverErrors?: Record<string, string[]>;
}

export interface ProjectDialogInstance {
    initialCreateData: ProjectDialogCreatePayload | null;
    serverErrors?: Record<string, string[]>;
}

export interface ModifyProjectDialogInstance {
    projectId: string;
    initialData: ModifyProjectPayload | null;
    forceEnable: boolean;
    serverErrors?: Record<string, string[]>;
}

export interface RepeatingDialogInstance {
    repeatingId: string | null;
    mode: StepDialogMode;
    viewRecord: RepeatingViewRecord | null;
    initialCreateData: RepeatingDialogPayload | null;
    serverErrors?: Record<string, string[]>;
}
