import type { ChainlistProjectData } from 'features/chainlists/shared/series/ProjectItem.types';

export interface TimelineDialogPayload {
    project_id: string;
}

export interface TimelineDialogProps {
    isOpen: boolean;
    projects: ChainlistProjectData[];
    pendingIds?: Set<string>;
    initialProjectId?: string | null;
    onSave: (payload: TimelineDialogPayload) => void;
    onCancel: () => void;
}
