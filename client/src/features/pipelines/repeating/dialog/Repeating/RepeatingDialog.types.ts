import type { RepeatingFrequency } from 'features/pipelines/repeating/series/RepeatingItem.types';
import type { PipelineProjectData } from 'features/pipelines/projects/series/ProjectItem.types';

export interface RepeatingDialogPayload {
    project_id: string;
    name: string;
    frequency: RepeatingFrequency;
    starts_at: string;
}

export interface RepeatingViewRecord {
    project_id: string;
    name: string;
    frequency: RepeatingFrequency;
    starts_at: string;
}

export interface RepeatingDialogProps {
    isOpen: boolean;
    mode?: 'edit' | 'view';
    viewRecord?: RepeatingViewRecord | null;
    initialCreateData?: RepeatingDialogPayload | null;
    projects: PipelineProjectData[];
    serverFieldErrors?: Record<string, string[]>;
    onSave: (payload: RepeatingDialogPayload) => void;
    onCancel: () => void;
}
