import { createContext, useContext } from 'react';
import type { ReactNode } from 'react';
import { useNoteViewModel } from './NoteProvider.viewmodel';
import type { NoteContextValue } from './NoteProvider.types';

const NoteContext = createContext<NoteContextValue | null>(null);

export function useNoteContext() {
    const ctx = useContext(NoteContext);
    if (!ctx) throw new Error('useNoteContext must be within NoteProvider');
    return ctx;
}

export function NoteProvider({ children }: { children: ReactNode }) {
    const value = useNoteViewModel();

    return <NoteContext.Provider value={value}>{children}</NoteContext.Provider>;
}
