import type { PipelineBlueprintData } from 'features/pipelines/blueprints/series/BlueprintItem.types';

export interface FormulaField {
    label: string;
    formula: string;
}

export interface LinkStepDialogPayload {
    name: string;
    color: string | null;
    linkBlueprintId: string;
    setting_async_mode: boolean;
    setting_independent_form: boolean;
    setting_forward_uploads: boolean;
    setting_computed_columns: boolean;
    formula_data: FormulaField[];
}

export interface LinkStepDialogProps {
    isOpen: boolean;
    mode?: 'edit' | 'view';
    formType?: 'create' | 'modify';
    forceEnable?: boolean;
    viewRecord?: LinkStepDialogPayload | null;
    blueprintOptions: { label: string; value: string }[];
    hostBlueprintId?: string | null;
    allBlueprints?: PipelineBlueprintData[];
    initialData?: LinkStepDialogPayload | null;
    stepNumber: number;
    serverFieldErrors?: Record<string, string[]>;
    onSave: (payload: LinkStepDialogPayload) => void;
    onCancel: () => void;
}
