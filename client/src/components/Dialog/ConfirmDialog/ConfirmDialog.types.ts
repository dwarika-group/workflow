export interface ConfirmDialogProps {
    isOpen: boolean;
    description: string;
    onConfirm: () => void;
    onCancel: () => void;
}
