import { ScopedKey } from 'hooks/useLocalStorage';
import { useDrawerToggle } from 'hooks/useDrawerToggle';
import type { NoteContextValue } from './NoteProvider.types';

export function useNoteViewModel(): NoteContextValue {
    return useDrawerToggle(ScopedKey.drawer.note.toggle);
}
