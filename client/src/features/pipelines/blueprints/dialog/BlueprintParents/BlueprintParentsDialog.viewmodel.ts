import { useFrozenWhileOpen } from 'hooks/useFrozenWhileOpen';
import type { BlueprintParentsDialogProps } from './BlueprintParentsDialog.types';

export function useBlueprintParentsDialogViewModel({
    isOpen,
    title,
    items,
}: Pick<BlueprintParentsDialogProps, 'isOpen' | 'title' | 'items'>) {
    return useFrozenWhileOpen({ title, items }, isOpen);
}
