import type { ChainlistProjectData } from 'features/chainlists/shared/series/ProjectItem.types';

export interface TimelineDialogPayload {
    project_id: string;
}

export interface TimelineDialogProps {
    isOpen: boolean;
    projects: ChainlistProjectData[];
    initialProjectId?: string | null;
    onSave: (payload: TimelineDialogPayload) => void;
    onCancel: () => void;
}
