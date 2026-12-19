import type { ReactNode } from 'react';
import { useFrozenWhileOpen } from 'hooks/useFrozenWhileOpen';
import { useStableValue } from 'hooks/useStableValue';
import { DialogInstanceId } from './instances';
import type { DialogInstances as Dialog } from './useDialog';

export interface DialogControls<L = undefined> {
    id: string;
    isOpen: boolean;
    close: () => void;
    live: L;
}

interface DialogInstancesProps<T, L> {
    of: Dialog<T>;
    live?: (data: T) => L;
    children: (data: T, controls: DialogControls<L>) => ReactNode;
}

function DialogInstanceSlot<T, L>({
    id,
    data,
    isOpen,
    close,
    live,
    children,
}: {
    id: string;
    data: T;
    isOpen: boolean;
    close: () => void;
    live?: (data: T) => L;
    children: DialogInstancesProps<T, L>['children'];
}) {
    const shownData = useFrozenWhileOpen(data, isOpen);
    const liveValue = useStableValue(isOpen && live ? live(data) : undefined);
    const shownLive = useFrozenWhileOpen(liveValue, isOpen) as L;
    return (
        <DialogInstanceId.Provider value={id}>
            {children(shownData, { id, isOpen, close, live: shownLive })}
        </DialogInstanceId.Provider>
    );
}

export function DialogInstances<T, L = undefined>({ of: dialog, live, children }: DialogInstancesProps<T, L>) {
    return dialog.instances.map(({ id, data, isOpen }) => (
        <DialogInstanceSlot
            key={id}
            id={id}
            data={data}
            isOpen={isOpen}
            close={() => dialog.close(id)}
            live={live}
        >
            {children}
        </DialogInstanceSlot>
    ));
}
