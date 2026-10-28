import type { Employee } from 'providers/EmployeeProvider';

export type ProjectDoerMode = 'EVERYONE' | 'WHITELIST' | 'BLACKLIST';

export interface ModifyProjectPayload {
    name: string;
    doers: Employee[];
    doer_mode: ProjectDoerMode;
    doer_ids: string[];
    project_id: string;
}

export interface ModifyProjectSavePayload {
    name: string;
    doer_mode: ProjectDoerMode;
    doer_ids: string[];
}

export interface ModifyProjectDialogProps {
    isOpen: boolean;
    forceEnable?: boolean;
    initialData?: ModifyProjectPayload | null;
    serverFieldErrors?: Record<string, string[]>;
    onSave: (payload: ModifyProjectSavePayload) => void;
    onCancel: () => void;
}
