export interface RenameDialogProps {
    isOpen: boolean;
    initialName: string;
    forceEnable?: boolean;
    serverFieldErrors?: Record<string, string[]>;
    onSave: (name: string) => void;
    onCancel: () => void;
}
