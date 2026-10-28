import { useDialogStackVisibility } from 'components/Dialog/stack';
import { useFrozenWhileOpen } from 'hooks/useFrozenWhileOpen';
import type { ConfirmDialogProps } from './ConfirmDialog.types';

export function useConfirmDialogViewModel({ isOpen, description }: Pick<ConfirmDialogProps, 'isOpen' | 'description'>) {
    const frozenDescription = useFrozenWhileOpen(description, isOpen);
    const suppressed = useDialogStackVisibility(isOpen);

    return { frozenDescription, suppressed };
}
