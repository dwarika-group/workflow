import { useContext, type ReactNode } from 'react';
import { DialogItemPresence } from './itemBinding';

export function DialogItemScope({ present, children }: { present: boolean; children: ReactNode }) {
    const parentPresent = useContext(DialogItemPresence);
    return <DialogItemPresence.Provider value={parentPresent && present}>{children}</DialogItemPresence.Provider>;
}
