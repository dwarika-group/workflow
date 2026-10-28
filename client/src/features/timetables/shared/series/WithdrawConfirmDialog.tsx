import { ConfirmDialog } from 'components';

interface WithdrawConfirmDialogProps {
    isOpen: boolean;
    description: string;
    onCancel: () => void;
    onConfirm: () => void;
}

export function WithdrawConfirmDialog({ isOpen, description, onCancel, onConfirm }: WithdrawConfirmDialogProps) {
    return <ConfirmDialog isOpen={isOpen} description={description} onCancel={onCancel} onConfirm={onConfirm} />;
}
