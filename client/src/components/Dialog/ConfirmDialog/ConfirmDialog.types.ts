export interface ConfirmDialogProps {
    isOpen: boolean;
    itemPresent?: boolean;
    description: string;
    onConfirm: () => void;
    onCancel: () => void;
}
