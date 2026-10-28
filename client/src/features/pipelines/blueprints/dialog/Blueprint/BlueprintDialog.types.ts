export interface BlueprintDialogPayload {
    name: string;
    description: string;
}

export interface BlueprintDialogProps {
    isOpen: boolean;
    formType?: 'create' | 'modify';
    forceEnable?: boolean;
    initialData?: BlueprintDialogPayload | null;
    serverFieldErrors?: Record<string, string[]>;
    onSave: (payload: BlueprintDialogPayload) => void;
    onCancel: () => void;
}
