export interface BlueprintDialogProps {
    isOpen: boolean;
    onClose: () => void;
    onDiscontinue: (id: string, onRestore?: () => void) => void;
}
