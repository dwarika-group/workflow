export interface StepDialogContext {
    blueprintId: string;
    stepId: string | null;
}

export type StepDialogMode = 'edit' | 'view';

export type DialogFormType = 'create' | 'modify';
