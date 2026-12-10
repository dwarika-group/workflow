export interface DiscreditInput {
    text: string;
    points: number;
}

export interface Discredit {
    id: string;
    deductee_id: string;
    deductor_id: string | null;
    text: string;
    points: number;
    timestamp: string;
}

export interface DiscreditDialogProps {
    isOpen: boolean;
    title?: string;
    initialInputs?: DiscreditInput[];
    forceEnable?: boolean;
    isModify?: boolean;
    serverFieldErrors?: Record<string, string[]>;
    onClose: () => void;
    onSave: (items: DiscreditInput[]) => void;
}
