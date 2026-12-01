import type { BlueprintOption } from 'features/chainlists/workspace/series/WorkspaceView.types';

export interface WorkspaceDialogPayload {
    blueprint_id: string;
}

export interface WorkspaceDialogProps {
    isOpen: boolean;
    blueprints: BlueprintOption[];
    pendingIds?: Set<string>;
    initialBlueprintId?: string | null;
    onSave: (payload: WorkspaceDialogPayload) => void;
    onCancel: () => void;
}
