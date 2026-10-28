export interface ProjectRowInput {
    name: string;
    start_number: number;
}

export interface ProjectDialogCreatePayload {
    blueprint_id: string;
    rows: ProjectRowInput[];
}

export interface ProjectDialogOption {
    label: string;
    value: string;
}

export interface ProjectDialogProps {
    isOpen: boolean;
    blueprintOptions: ProjectDialogOption[];
    initialCreateData?: ProjectDialogCreatePayload | null;
    serverFieldErrors?: Record<string, string[]>;
    onSave: (payload: ProjectDialogCreatePayload) => void;
    onCancel: () => void;
}
