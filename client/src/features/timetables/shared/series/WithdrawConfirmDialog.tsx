import { ConfirmDialog } from 'components';

interface WithdrawConfirmDialogProps {
    isOpen: boolean;
    itemPresent?: boolean;
    description: string;
    onCancel: () => void;
    onConfirm: () => void;
}

export function WithdrawConfirmDialog({
    isOpen,
    itemPresent,
    description,
    onCancel,
    onConfirm,
}: WithdrawConfirmDialogProps) {
    return (
        <ConfirmDialog
            isOpen={isOpen}
            itemPresent={itemPresent}
            description={description}
            onCancel={onCancel}
            onConfirm={onConfirm}
        />
    );
}
