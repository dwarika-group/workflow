import type { FormPrefill } from 'features/chainlists/shared/utility/formPrefill';
import type { ChainlistStep } from 'features/chainlists/shared/series/BlueprintItem.types';
import type {
    ChainlistFile,
    DoerChoice,
    PointResolution,
    RowFormField,
} from 'features/chainlists/shared/series/Task.types';
import type { TaskRow, TaskPoint } from './TimelineView.types';

export interface OrderedPoint {
    step: ChainlistStep;
    point: TaskPoint;
    pointIndex: number;
}

export interface StepFormDialogTarget {
    pointId: string;
    label: string;
    projectId: string;
    blueprintId: string;
    prefill: FormPrefill;
}

export interface ProjectTaskRowProps {
    projectId: string;
    row: TaskRow;
    steps: ChainlistStep[];
    canWrite: boolean;
    writeDisabled?: boolean;
    currentEmployeeId: string | null;
    pendingIds?: Set<string>;
    pendingDoerChoiceIds?: Set<string>;
    onResolve: (rowId: string, pointIndex: number, resolution: PointResolution) => void;
    onChooseDoer: (rowId: string, pointIndex: number, doerChoice: DoerChoice) => void;
    onUploadFiles: (taskId: string, files: File[]) => Promise<void>;
    onDeleteAttachment: (taskId: string, file: ChainlistFile) => void;
    onOpenForm: (target: StepFormDialogTarget) => void;
    onSaveRemarks: (taskId: string, value: string, expected: string) => void;
    getLinkProgress: (targetBlueprintId: string, linkedRowId: string | null) => { done: number; total: number };
    getLinkNodeCount: (targetBlueprintId: string, serialNumber: number) => number;
    getLinkFormData: (targetBlueprintId: string, serialNumber: number, confirmed: RowFormField[]) => RowFormField[];
}
